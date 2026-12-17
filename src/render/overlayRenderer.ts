import {
  EVOLUTION_STAGES,
  type BiomeId,
  type CloneScarfStyle,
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
  ['....a.a', '....##b', 'l####l.', '.#####.', '.#...#.', '.a...a.'],
  // 1: grazing head-down (7x6)
  ['.......', '.......', 'l###...', '.#####a', '.#..##b', '.a..#.a'],
  // 2: trot stride A (7x6)
  ['....a.a', '....##b', 'l####l.', '.#####.', '#....#.', 'a.....a'],
  // 3: trot stride B (7x6)
  ['....a.a', '....##b', 'l####l.', '.#####.', '..#.#..', '.a...a.'],
];

const DEER_PALETTE: Record<string, string> = {
  '#': '#9c663b',
  l: '#d9b589',
  a: '#5c3b24',
  b: '#221814',
};

const FISH_FRAMES: readonly (readonly string[])[] = [
  // 0: tail up (4x2)
  ['#.h#', '.###'],
  // 1: tail down (4x2)
  ['..h#', '####'],
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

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
  kind?: 'spark' | 'dust' | 'ice' | 'wind' | 'debris' | 'ember' | 'blink' | 'ki';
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
  portals?: ReadonlyArray<{
    x: number;
    y: number;
    radius: number;
    color: string;
    coreColor: string;
  }>;
  meteors?: ReadonlyArray<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    age: number;
  }>;
  discs?: ReadonlyArray<{
    x: number;
    y: number;
    radius: number;
    age: number;
  }>;
  kiBlasts?: ReadonlyArray<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    color: string;
    age: number;
    seed: number;
    heavy: boolean;
  }>;
  kiMuzzles?: ReadonlyArray<{
    x: number;
    y: number;
    angle: number;
    radius: number;
    age: number;
    maxAge: number;
    seed: number;
  }>;
  kiImpacts?: ReadonlyArray<{
    x: number;
    y: number;
    radius: number;
    age: number;
    maxAge: number;
    seed: number;
    heavy: boolean;
  }>;
  kiSparks?: ReadonlyArray<OverlayParticleVFX>;
  friezaOrbs?: ReadonlyArray<{
    x: number;
    y: number;
    radius: number;
    charge: number;
  }>;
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

export interface OverlayActorView {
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
  cloudDensity?: number;
  transformCharge?: number;
  transformBurstTimer?: number;
  rig: OverlayRigView;
  scarf: OverlayScarfView;
  scarfColor?: 'red' | CloneScarfStyle;
  afterimages?: readonly OverlayAfterimage[];
  showAfterimages?: boolean;
}

export interface OverlayCloneState {
  actor: OverlayActorView;
  vfx?: OverlayVFX;
  stance: 'friend' | 'enemy';
}

export interface OverlayRenderState {
  cameraX: number;
  cameraY: number;
  zoom: number;
  timeSec: number;
  timeOfDay: number;
  weather?: WeatherType;
  biome?: BiomeId;
  sampleMat?: (wx: number, wy: number) => number;
  player: OverlayActorView;
  clone?: OverlayCloneState | null;
  vfx?: OverlayVFX;
  wildlife?: readonly OverlayWildlife[];
  sandbox?: OverlaySandboxPreview | null;
}

const MAX_BIOME_MOTES = 96;
const MAX_WIND_RIBBONS = 16;

interface BiomeMote {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  rotSpeed: number;
  phase: number;
  freq: number;
  amp: number;
  alpha: number;
  colorIdx: number;
  kind: number; // 0: leaf, 1: needle, 2: sand/dust, 3: snow/ice, 4: boreal glow, 5: ash/ember, 6: cherry petal
  worldSpace: boolean;
  landed: boolean;
  restAge: number;
}

interface WindRibbon {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  length: number;
  amp: number;
  freq: number;
  phase: number;
  life: number;
  maxLife: number;
  curlDir: number;
  curlRadius: number;
  alpha: number;
}

const MEADOW_MOTE_COLORS = ['#68a84b', '#88c057', '#d8a93e', '#e5c158'] as const;
const CHERRY_MOTE_COLORS = ['#ff9ec4', '#ffc2db', '#f58cb6', '#ffe0ee'] as const;
const AUTUMN_MOTE_COLORS = ['#e06c2c', '#d94826', '#eba834', '#c4521f'] as const;
const FOREST_MOTE_COLORS = ['#2f6b3d', '#3e7d47', '#c46b2b', '#d98a38'] as const;
const DESERT_MOTE_COLORS = ['#d8b078', '#e6c690', '#c69358', '#efd6a6'] as const;
const ALPINE_MOTE_COLORS = ['#eef7ff', '#cfe9ff', '#b5dcff', '#ffffff'] as const;
const AURORA_MOTE_COLORS = ['#56f2b4', '#49d8e8', '#a378ff', '#78ffcf'] as const;
const BARREN_MOTE_COLORS = ['#3b3638', '#52494b', '#d95b26', '#ff8738'] as const;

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

  // Pooled screen-space atmospheric VFX (zero per-frame allocations)
  private readonly biomeMotes: BiomeMote[] = Array.from({ length: MAX_BIOME_MOTES }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 2,
    rot: 0,
    rotSpeed: 0,
    phase: 0,
    freq: 1,
    amp: 12,
    alpha: 0.6,
    colorIdx: 0,
    kind: 0,
    worldSpace: false,
    landed: false,
    restAge: 0,
  }));
  private readonly windRibbons: WindRibbon[] = Array.from({ length: MAX_WIND_RIBBONS }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    length: 80,
    amp: 4,
    freq: 0.08,
    phase: 0,
    life: 0,
    maxLife: 1.5,
    curlDir: 1,
    curlRadius: 8,
    alpha: 0.25,
  }));
  private lastTimeSec = 0;
  private biomeBlend = { desert: 0, alpine: 0, aurora: 0, barren: 0, hills: 0, hillsR: 54, hillsG: 94, hillsB: 78 };
  private lastCamX = 0;
  private lastCamY = 0;
  private hasLastCam = false;
  private moteSpawnAccum = 0;
  private windSpawnAccum = 0;
  private rngState = 0x9e3779b9;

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

    const dt =
      this.lastTimeSec > 0 && state.timeSec >= this.lastTimeSec
        ? Math.min(0.05, state.timeSec - this.lastTimeSec)
        : 1 / 60;
    this.lastTimeSec = state.timeSec;

    // 0. Biome & Time-of-Day atmospheric background layers (behind weather, entities, HUD)
    this.drawBiomeAndTimeBackground(ctx, state);

    // Subtle weather streaks in screen space behind hero
    if (state.weather && state.weather !== 'clear') {
      this.drawWeatherOverlay(ctx, state.weather, state.timeSec, state.cameraX, state.cameraY);
    }

    // 0b. Pooled screen-space curling wind breeze ribbons & falling biome leaves/motes
    this.updateAndDrawWindRibbons(ctx, state, dt);
    this.updateAndDrawBiomeMotes(ctx, state, dt);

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

    // 4-8. Autonomous Blue-Scarf Clone (rendered behind hero if present)
    if (state.clone) {
      this.renderActorAndVFX(ctx, state.clone.actor, state.clone.vfx, state.timeSec);
      // Subtle 1px stance indicator pip above clone head (cobalt for Friend, crimson for Enemy)
      const ch = state.clone.actor.rig.head;
      fillPixel(ctx, ch.x, ch.y - 6, state.clone.stance === 'enemy' ? '#ff3844' : '#45b6ff');
    }

    // 4-8. Hero (afterimages, auras, 16-node pixel red scarf, stickman rig) + Mach cone + Active Power VFX
    this.renderActorBackLayers(ctx, state.player, state.vfx, state.timeSec);
    this.drawHeroAirVortexAndMachCone(ctx, state);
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

  private renderActorAndVFX(
    ctx: CanvasRenderingContext2D,
    actor: OverlayActorView,
    vfx: OverlayVFX | undefined,
    timeSec: number
  ): void {
    this.renderActorBackLayers(ctx, actor, vfx, timeSec);
    if (vfx) {
      this.drawPowerVFX(ctx, vfx, actor, timeSec);
    }
  }

  private renderActorBackLayers(
    ctx: CanvasRenderingContext2D,
    actor: OverlayActorView,
    vfx: OverlayVFX | undefined,
    timeSec: number
  ): void {
    if (actor.showAfterimages !== false && actor.afterimages && actor.afterimages.length > 0) {
      this.drawAfterimages(ctx, actor.afterimages, actor.stage);
    }
    if (actor.stage > 0) {
      this.drawTransformationAura(ctx, actor, timeSec);
    }
    if ((actor.transformCharge ?? 0) > 0.02 || (actor.transformBurstTimer ?? 0) > 0.02) {
      this.drawChargeAura(ctx, actor, timeSec);
    }
    if (actor.meditating) {
      this.drawMeditationVisual(ctx, actor, timeSec);
    }
    if (vfx?.protectiveAura?.active) {
      this.drawProtectiveAura(ctx, vfx.protectiveAura, actor.stage, timeSec);
    }
    if (vfx?.portals) {
      for (const portal of vfx.portals) this.drawPortalVFX(ctx, portal, timeSec);
    }
    if (vfx?.meteors) {
      for (const meteor of vfx.meteors) this.drawMeteorVFX(ctx, meteor, timeSec);
    }
    if (vfx?.discs) {
      for (const disc of vfx.discs) this.drawDiscVFX(ctx, disc, timeSec);
    }
    if (vfx?.kiMuzzles) {
      for (const mz of vfx.kiMuzzles) this.drawKiMuzzleVFX(ctx, mz, timeSec);
    }
    if (vfx?.kiBlasts) {
      for (const kb of vfx.kiBlasts) this.drawKiBlastVFX(ctx, kb, timeSec);
    }
    if (vfx?.kiImpacts) {
      for (const im of vfx.kiImpacts) this.drawKiImpactVFX(ctx, im, timeSec);
    }
    if (vfx?.friezaOrbs) {
      for (const orb of vfx.friezaOrbs) this.drawFriezaSupernovaVFX(ctx, orb, timeSec);
    }

    this.drawRedScarf(ctx, actor.scarf, actor.stage, actor.speed, timeSec, actor.scarfColor ?? 'red');
    this.drawStickmanRig(
      ctx,
      actor.rig,
      actor.stage,
      Boolean(vfx?.heatVisionActive),
      vfx?.heatVisionTarget ?? null,
      timeSec
    );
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
    const cloud = p.cloudDensity ?? 0;
    const offsets = cloud > 0.05 ? [-8.0, -4.0, -1.5, 2.0, 4.5, 8.0] : [-4.0, -1.5, 2.0, 4.5];
    for (let k = 0; k < offsets.length; k++) {
      const off = offsets[k];
      const baseAlpha = (k === 1 || k === 2 || (cloud > 0.05 && (k === 2 || k === 3)) ? 0.44 : 0.28) * intensity * (1 + cloud * 0.7);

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
    const timeSec = state.timeSec;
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

    // Supersonic Mach vapor cone + cloud-shredding contrail when crossing cloud banks
    const cloud = p.cloudDensity ?? 0;
    if (intensity > 0.35 || state.vfx?.machCone?.active || (cloud > 0.04 && speed > 160)) {
      const angle = Math.atan2(dirY, dirX);
      const coneAlpha = Math.min(0.72, (intensity - 0.25) * 0.8 + cloud * 0.38);
      const coneLen = 16 + intensity * 15 + cloud * 26;
      const coneHalf = 8 + intensity * 7 + cloud * 10;

      ctx.translate(head.x + dirX * 3.5, head.y + dirY * 3.5);
      ctx.rotate(angle);

      if (intensity > 0.35 || state.vfx?.machCone?.active) {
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

        // Classic jet shock diamonds riding the cone axis
        const diamondAlpha = Math.min(0.65, 0.22 + intensity * 0.28 + cloud * 0.2);
        for (let d = 0; d < 3; d++) {
          const dx = -coneLen * (0.26 + d * 0.22);
          const dr = coneHalf * (0.34 - d * 0.07);
          ctx.fillStyle = `rgba(255, 255, 255, ${(diamondAlpha * (1 - d * 0.22)).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(dx, 0, dr * 0.42, dr, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Torn cloud vapor: puffs and ribbons streaming off the hull
      if (cloud > 0.04 && speed > 160) {
        ctx.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 16; i++) {
          const prog = (timeSec * 1.8 + i / 16) % 1;
          const px = -prog * (30 + cloud * 70);
          const spread = (0.4 + prog) * (4 + cloud * 10);
          const py = Math.sin(i * 2.4 + timeSec * 5) * spread;
          const rr = (0.8 + prog * 3.2) * (0.6 + cloud);
          const alpha = (1 - prog) * (0.08 + cloud * 0.22);
          ctx.fillStyle = `rgba(236, 246, 255, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, rr, 0, Math.PI * 2);
          ctx.fill();
        }

        for (let side = -1; side <= 1; side += 2) {
          ctx.strokeStyle = `rgba(240, 250, 255, ${(0.18 + cloud * 0.38).toFixed(3)})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          for (let i = 0; i <= 10; i++) {
            const t = i / 10;
            const px = -t * coneLen * 1.9;
            const py = side * (coneHalf * 0.55 + t * (4 + cloud * 10)) + Math.sin(t * 9 + timeSec * 8) * 2.2;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }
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
    } else if (stage === 7) {
      // Stage 7 (Tempest Sovereign): swirling azure gale spirals, storm-cloud base wisps & fulgurite gold lightning forks
      const r = 32 * powerScale;
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.6);
      glow.addColorStop(0, 'rgba(220, 252, 255, 0.72)');
      glow.addColorStop(0.35, 'rgba(28, 212, 255, 0.42)');
      glow.addColorStop(0.75, 'rgba(255, 244, 143, 0.14)');
      glow.addColorStop(1, 'rgba(0, 140, 220, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      // Dual spiraling cyclone ribbons rising around body
      for (let strand = 0; strand < 2; strand++) {
        ctx.strokeStyle = strand === 0 ? 'rgba(28, 212, 255, 0.78)' : 'rgba(255, 244, 143, 0.58)';
        ctx.lineWidth = strand === 0 ? 1.5 : 1.05;
        ctx.beginPath();
        for (let step = 0; step <= 18; step++) {
          const t = step / 18;
          const phase = timeSec * (strand === 0 ? 7.5 : -6.2) + strand * Math.PI + t * 5.2;
          const rx = (16 - t * 6 + Math.sin(timeSec * 8 + t * 4) * 2) * powerScale;
          const px = Math.cos(phase) * rx;
          const py = 12 - t * 32 * powerScale + Math.sin(phase) * 2.5;
          if (step === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Hovering storm-cloud wisps near feet
      ctx.globalAlpha = 0.55;
      for (let c = 0; c < 4; c++) {
        const cxOff = Math.sin(timeSec * 3.1 + c * 1.7) * 11 * powerScale;
        const cyOff = 10 + Math.cos(timeSec * 4.2 + c * 2.1) * 1.8;
        ctx.fillStyle = c % 2 === 0 ? '#7de6ff' : '#d8f7ff';
        ctx.beginPath();
        ctx.ellipse(cxOff, cyOff, 5.5 * powerScale, 2.1, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Jagged fulgurite gold & cyan lightning forks
      ctx.globalAlpha = 0.92;
      const arcSeed = Math.floor(timeSec * 22);
      for (let aIdx = 0; aIdx < 4; aIdx++) {
        const startA = (arcSeed * 1.9 + aIdx * 1.57) % (Math.PI * 2);
        let lx = Math.cos(startA) * 7;
        let ly = Math.sin(startA) * 8 - 1;
        for (let seg = 1; seg <= 3; seg++) {
          const sa = startA + seg * 0.42 * (aIdx % 2 === 0 ? 1 : -1);
          const dist = (7 + seg * 5.2) * powerScale;
          const nx = Math.cos(sa) * dist + Math.sin(arcSeed * 9 + seg * 11 + aIdx) * 3.2;
          const ny = Math.sin(sa) * dist + Math.cos(arcSeed * 7 + seg * 13 + aIdx) * 3.2 - 1;
          drawPixelLine(ctx, lx, ly, nx, ny, 1, seg === 2 ? '#fff48f' : '#1cd4ff');
          lx = nx;
          ly = ny;
        }
      }
      ctx.globalAlpha = 1;
    } else if (stage === 8) {
      // Stage 8 (Chronos Fracture): geometric astrolabe dials, hour ticks & orbiting temporal diamond shards
      const r = 34 * powerScale;
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.55);
      glow.addColorStop(0, 'rgba(205, 255, 248, 0.72)');
      glow.addColorStop(0.36, 'rgba(94, 123, 255, 0.42)');
      glow.addColorStop(0.75, 'rgba(128, 255, 232, 0.16)');
      glow.addColorStop(1, 'rgba(50, 75, 220, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      // Counter-rotating concentric segmented astrolabe rings + 12 clockwork ticks
      const outerR = 20 * powerScale;
      const innerR = 13.5 * powerScale;
      ctx.strokeStyle = 'rgba(94, 123, 255, 0.85)';
      ctx.lineWidth = 1.1;
      for (let seg = 0; seg < 4; seg++) {
        const a0 = timeSec * 1.2 + seg * (Math.PI / 2);
        ctx.beginPath();
        ctx.arc(0, -1, outerR, a0, a0 + Math.PI * 0.34);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(128, 255, 232, 0.8)';
      ctx.lineWidth = 0.95;
      for (let seg = 0; seg < 3; seg++) {
        const a0 = -timeSec * 1.85 + seg * ((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, -1, innerR, a0, a0 + Math.PI * 0.44);
        ctx.stroke();
      }

      // 12 precision chrono ticks
      for (let tick = 0; tick < 12; tick++) {
        const a = (tick / 12) * Math.PI * 2 + timeSec * 0.4;
        const r0 = 17.2 * powerScale;
        const r1 = (tick % 3 === 0 ? 22.2 : 19.8) * powerScale;
        drawPixelLine(
          ctx,
          Math.cos(a) * r0,
          Math.sin(a) * r0 - 1,
          Math.cos(a) * r1,
          Math.sin(a) * r1 - 1,
          1,
          tick % 3 === 0 ? '#ffffff' : '#80ffe8'
        );
      }

      // 4 orbiting temporal diamond shards
      for (let sIdx = 0; sIdx < 4; sIdx++) {
        const a = timeSec * 2.1 + (sIdx * Math.PI) / 2;
        const sx = Math.cos(a) * 16.5 * powerScale;
        const sy = Math.sin(a) * 16.5 * powerScale - 1;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(a + Math.PI / 4);
        ctx.fillStyle = sIdx % 2 === 0 ? '#80ffe8' : '#ffffff';
        ctx.fillRect(-1.8, -1.8, 3.6, 3.6);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    } else if (stage === 9) {
      // Stage 9 (Abyssal Nova): obsidian singularity core, tilted magenta accretion disk & polar jets
      const r = 36 * powerScale;
      const glow = ctx.createRadialGradient(0, 0, 3, 0, 0, r * 1.6);
      glow.addColorStop(0, 'rgba(12, 2, 18, 0.85)');
      glow.addColorStop(0.28, 'rgba(255, 31, 122, 0.56)');
      glow.addColorStop(0.64, 'rgba(255, 184, 240, 0.22)');
      glow.addColorStop(1, 'rgba(140, 10, 80, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.6, 0, Math.PI * 2);
      ctx.fill();

      // Event horizon ring around silhouette
      const coreR = Math.round(13.5 * powerScale);
      drawPixelRing(ctx, 0, -1, coreR, '#0a0210');
      drawPixelRing(ctx, 0, -1, coreR + 1, '#ff1f7a');

      ctx.globalCompositeOperation = 'lighter';
      // Polar vertical plasma jets
      const jetH = (26 + 4 * Math.sin(timeSec * 14)) * powerScale;
      const jetGrad = ctx.createLinearGradient(0, -jetH, 0, jetH);
      jetGrad.addColorStop(0, 'rgba(255, 31, 122, 0)');
      jetGrad.addColorStop(0.35, 'rgba(255, 184, 240, 0.72)');
      jetGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.9)');
      jetGrad.addColorStop(0.65, 'rgba(255, 184, 240, 0.72)');
      jetGrad.addColorStop(1, 'rgba(255, 31, 122, 0)');
      ctx.fillStyle = jetGrad;
      ctx.fillRect(-1.4, -jetH, 2.8, jetH * 2);

      // Tilted relativistic accretion disk + streaking plasma knots
      ctx.save();
      ctx.rotate(-0.34);
      ctx.scale(1, 0.34);
      for (let ring = 0; ring < 2; ring++) {
        ctx.strokeStyle = ring === 0 ? 'rgba(255, 31, 122, 0.9)' : 'rgba(255, 184, 240, 0.75)';
        ctx.lineWidth = ring === 0 ? 2.2 : 1.3;
        ctx.beginPath();
        ctx.arc(0, 0, (21 + ring * 5.5) * powerScale, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let k = 0; k < 12; k++) {
        const a = timeSec * 4.4 + (k / 12) * Math.PI * 2;
        const rad = (19 + (k % 3) * 3.5) * powerScale;
        fillPixel(ctx, Math.cos(a) * rad, Math.sin(a) * rad, k % 2 === 0 ? '#ffffff' : '#ff1f7a');
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    } else if (stage >= 10) {
      // Stage 10 (Scarlet Zenith): rig-anchored celestial halo over head + facing/flight-swept scarlet ribbon wings
      const spineDx = player.rig.neck.x - player.rig.pelvis.x;
      const spineDy = player.rig.neck.y - player.rig.pelvis.y;
      const spineLen = Math.hypot(spineDx, spineDy) || 1;
      const ux = spineDx / spineLen;
      const uy = spineDy / spineLen;
      const spineAngle = Math.atan2(ux, -uy);

      const headDx = player.rig.head.x - player.rig.neck.x;
      const headDy = player.rig.head.y - player.rig.neck.y;
      const headLen = Math.hypot(headDx, headDy) || 1;
      const hx = headLen > 0.2 ? headDx / headLen : ux;
      const hy = headLen > 0.2 ? headDy / headLen : uy;
      const headAngle = Math.atan2(hx, -hy);

      const facing = (player.rig.facing ?? player.facing ?? 1) < 0 ? -1 : 1;
      const flightBlend = player.flying ? Math.min(1, Math.max(0, (player.speed - 45) / 180)) : 0;
      const medBlend = player.meditating ? 1 : 0;
      const chargeBlend = Math.min(1, (player.transformCharge ?? 0) + (player.transformBurstTimer ?? 0));

      const pulse = 1 + 0.06 * Math.sin(timeSec * 8);
      const r = 40 * powerScale * pulse;
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.65);
      glow.addColorStop(0, 'rgba(255, 248, 225, 0.88)');
      glow.addColorStop(0.34, 'rgba(255, 20, 57, 0.5)');
      glow.addColorStop(0.72, 'rgba(255, 245, 214, 0.18)');
      glow.addColorStop(1, 'rgba(255, 20, 57, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.65, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';

      // Anchored at upper back (rig.neck) in body-rotated space so wings always trail behind -facing & tilt with spine
      ctx.save();
      ctx.translate(player.rig.neck.x - cx, player.rig.neck.y - cy);
      ctx.rotate(spineAngle);

      const flapSpeed = 3.9 + flightBlend * 6.4 - medBlend * 1.6 + chargeBlend * 5.0;
      const spreadScale = (1 + chargeBlend * 0.22 - medBlend * 0.14) * powerScale;
      // Sweep wings backward along -facing and further toward tail (+Y in body space) during high-speed flight
      const sweepY = flightBlend * 13.5 + medBlend * 4.5;
      const rootX = -facing * 1.0;

      for (let layer = 0; layer < 2; layer++) {
        // layer 0: far upper shoulder wing; layer 1: near slightly lower wing for 2.5D depth
        const layerOffY = layer === 0 ? -0.4 : 1.4;
        const layerScale = layer === 0 ? 0.92 : 1.05;
        for (let w = 0; w < 3; w++) {
          const flapWave = Math.sin(timeSec * flapSpeed - w * 0.58 + layer * 0.75);
          const tipWave = Math.sin(timeSec * (flapSpeed + 3.2) - w * 0.9 + layer * 1.1);
          const span = (17 + w * 5.2 - flightBlend * 2.5) * spreadScale * layerScale;
          const baseLift = (-11 + w * 5.6 + layer * 2.2) * (1 - flightBlend * 0.45) + sweepY;
          const midLift = baseLift - 4.5 + flapWave * (1.9 + flightBlend * 1.8 - medBlend * 1.0);
          const tipLift = baseLift + flapWave * (3.2 + flightBlend * 2.6 - medBlend * 1.5) + tipWave * 1.4;
          const tipX = -facing * (span + tipWave * 1.2);
          const midX = -facing * span * 0.56;

          ctx.globalAlpha = (layer === 0 ? 0.58 : 0.78) - w * 0.14;
          ctx.fillStyle = w === 0 ? '#fff5d6' : layer === 0 && w === 1 ? '#ff4a68' : '#ff1439';
          ctx.beginPath();
          ctx.moveTo(rootX, layerOffY + w * 1.4);
          ctx.quadraticCurveTo(midX, midLift - 2.6, tipX, tipLift);
          ctx.quadraticCurveTo(midX, midLift + 3.4, rootX, layerOffY + 2.6 + w * 1.4);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();

      // Celestial halo crown locked directly above rig.head along head-to-neck axis
      const haloDist = 5.1 + 0.65 * Math.sin(timeSec * 4.2);
      const haloX = player.rig.head.x - cx + hx * haloDist;
      const haloY = player.rig.head.y - cy + hy * haloDist;
      const haloRx = (7.2 + 0.35 * Math.sin(timeSec * 5.5)) * powerScale;
      const haloRy = 2.15;

      ctx.save();
      ctx.translate(haloX, haloY);
      ctx.rotate(headAngle - facing * 0.14);
      ctx.globalAlpha = 0.92;
      ctx.strokeStyle = '#ff1439';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, haloRx, haloRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fff5d6';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.ellipse(0, 0, haloRx, haloRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Orbiting zenith glint circling the halo ring
      const crownA = timeSec * 2.6 * facing;
      fillPixel(ctx, Math.cos(crownA) * haloRx, Math.sin(crownA) * haloRy, '#ffffff');
      ctx.restore();

      // 4-point starlight glints drifting in orbital aura
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + timeSec * 0.9 * facing;
        const rad = (17 + 4 * Math.sin(timeSec * 3.5 + i * 1.7)) * powerScale;
        const sx = Math.cos(a) * rad;
        const sy = Math.sin(a) * rad * 1.15 - 1;
        const glintCol = i % 2 === 0 ? '#fff5d6' : '#ff1439';
        fillPixel(ctx, sx, sy, '#ffffff');
        fillPixel(ctx, sx - 1, sy, glintCol);
        fillPixel(ctx, sx + 1, sy, glintCol);
        fillPixel(ctx, sx, sy - 1, glintCol);
        fillPixel(ctx, sx, sy + 1, glintCol);
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private drawChargeAura(
    ctx: CanvasRenderingContext2D,
    player: OverlayRenderState['player'],
    timeSec: number
  ): void {
    const cx = Math.floor((player.rig.neck.x + player.rig.pelvis.x) * 0.5);
    const cy = Math.floor((player.rig.neck.y + player.rig.pelvis.y) * 0.5);
    const charge = Math.max(0, Math.min(1, player.transformCharge ?? 0));
    const burst = Math.max(0, Math.min(1, player.transformBurstTimer ?? 0));
    const targetStage = Math.max(
      1,
      Math.min(EVOLUTION_STAGES.length - 1, player.stage + (burst > 0.1 ? 0 : 1))
    ) as EvolutionStage;
    const nextMeta = EVOLUTION_STAGES[targetStage];
    const col = nextMeta.auraColor;
    const secCol = nextMeta.secondaryColor;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = 'lighter';

    // Shared subtle base radiance scaled by stage + charge
    const baseGlowR = 26 + charge * 36 + burst * 48 + targetStage * 2;
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, baseGlowR);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.28, col);
    glow.addColorStop(0.68, secCol);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = Math.min(0.8, 0.22 + charge * 0.4 + burst * 0.5);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, baseGlowR, 0, Math.PI * 2);
    ctx.fill();

    // Unique per-stage C-charge choreography (Stages 1..10)
    if (targetStage === 1) {
      // Stage I (Awakened Surge): warm golden flame plume + pulsing amber ground fissures
      const h = 44 + charge * 85 + burst * 90;
      const w = 10 + charge * 14 + burst * 18;
      const grad = ctx.createLinearGradient(0, 12, 0, -h);
      grad.addColorStop(0, secCol);
      grad.addColorStop(0.35, col);
      grad.addColorStop(1, 'rgba(255, 183, 51, 0)');
      ctx.globalAlpha = 0.45 + charge * 0.45 + burst * 0.4;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-w * 0.7, 12);
      ctx.quadraticCurveTo(0, -h * 0.45, 0, -h);
      ctx.quadraticCurveTo(w * 0.25, -h * 0.4, w * 0.7, 12);
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < 14; i++) {
        const life = (timeSec * (2.1 + charge * 1.4) + i * 0.14) % 1;
        ctx.globalAlpha = (1 - life) * 0.9;
        fillPixel(ctx, Math.sin(i * 3.7 + timeSec * 5) * w * 0.7, 10 - life * h * 0.75, i % 2 === 0 ? '#ffffff' : col);
      }
    } else if (targetStage === 2) {
      // Stage II (Voltaic Tempest): converging teal lightning cage & snapping ground electric circuit
      const cageR = 26 - charge * 9 + burst * 28;
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 10, cageR, cageR * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();

      const seed = Math.floor(timeSec * 30);
      const count = 4 + Math.floor(charge * 6);
      for (let aIdx = 0; aIdx < count; aIdx++) {
        const a0 = (seed * 1.7 + aIdx * ((Math.PI * 2) / count)) % (Math.PI * 2);
        let lx = Math.cos(a0) * cageR;
        let ly = Math.sin(a0) * cageR;
        for (let seg = 1; seg <= 3; seg++) {
          const frac = 1 - seg / 3.4;
          const nx = Math.cos(a0) * cageR * frac + Math.sin(seed * 11 + seg * 7 + aIdx) * 4;
          const ny = Math.sin(a0) * cageR * frac + Math.cos(seed * 9 + seg * 13 + aIdx) * 4;
          drawPixelLine(ctx, lx, ly, nx, ny, 1, seg % 2 === 0 ? '#ffffff' : col);
          lx = nx;
          ly = ny;
        }
      }
    } else if (targetStage === 3) {
      // Stage III (Crimson Overdrive): serrated crimson pressure spikes & shaking ground shockwaves
      const r = 14 + charge * 16 + burst * 24;
      for (let k = 0; k < 2; k++) {
        const rt = (timeSec * (3.2 + charge * 2.5) + k * 0.5) % 1;
        const rx = 10 + rt * (26 + charge * 26 + burst * 30);
        ctx.globalAlpha = (1 - rt) * (0.6 + charge * 0.35);
        ctx.strokeStyle = k === 0 ? col : secCol;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 10, rx, rx * 0.3, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.85;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + Math.sin(timeSec * 16 + i) * 0.2;
        const len = r + ((i % 2 === 0 ? 1 : 0.6) * (10 + Math.sin(timeSec * 24 + i * 3) * 6));
        drawPixelLine(ctx, Math.cos(a) * 6, Math.sin(a) * 6, Math.cos(a) * len, Math.sin(a) * len, 1, i % 3 === 0 ? '#ffffff' : col);
      }
    } else if (targetStage === 4) {
      // Stage IV (Solar Corona): contracting molten solar flare petals condensing into a radiant mini-sun
      const orbR = 6 + charge * 10 + burst * 26;
      ctx.globalAlpha = 0.75 + burst * 0.25;
      ctx.fillStyle = '#fff5cc';
      ctx.beginPath();
      ctx.arc(0, -1, orbR * 0.55, 0, Math.PI * 2);
      ctx.fill();

      const petalReach = (34 - charge * 18 + burst * 36);
      for (let p = 0; p < 8; p++) {
        const a = timeSec * 2.4 + (p / 8) * Math.PI * 2;
        drawPixelLine(
          ctx,
          Math.cos(a) * petalReach,
          Math.sin(a) * petalReach - 1,
          Math.cos(a) * orbR * 0.5,
          Math.sin(a) * orbR * 0.5 - 1,
          2,
          p % 2 === 0 ? col : secCol
        );
      }
    } else if (targetStage === 5) {
      // Stage V (Void Eclipse): inward-imploding dark eclipse vortex pulling violet gravity streams inside
      ctx.globalCompositeOperation = 'source-over';
      const eclipseR = Math.round(18 - charge * 7 + burst * 28);
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#07020e';
      ctx.beginPath();
      ctx.arc(0, -1, Math.max(4, eclipseR * 0.7), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      drawPixelRing(ctx, 0, -1, Math.max(5, eclipseR * 0.75), col);

      for (let i = 0; i < 16; i++) {
        const life = (timeSec * (1.8 + charge * 2.2) + i / 16) % 1;
        const a = i * 2.4 + life * 2.8;
        const dist = (38 + burst * 28) * (1 - life);
        const mx = Math.cos(a) * dist;
        const my = Math.sin(a) * dist - 1;
        ctx.globalAlpha = Math.sin(life * Math.PI);
        drawPixelLine(ctx, mx, my, mx * 0.82, my * 0.82, 1, i % 2 === 0 ? col : secCol);
      }
    } else if (targetStage === 6) {
      // Stage VI (Ascended Luminescence): 3 nested rotating hexagonal/diamond light seals aligning
      for (let s = 0; s < 3; s++) {
        const sealR = (14 + s * 7 + burst * 20) * (1 - charge * 0.18);
        const rot = timeSec * (s % 2 === 0 ? 1.8 : -1.5) * (1 - charge * 0.5) + s * 0.7;
        const sides = s === 1 ? 6 : 4;
        ctx.globalAlpha = 0.65 + charge * 0.3;
        ctx.strokeStyle = s === 0 ? '#ffffff' : s === 1 ? col : secCol;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (let v = 0; v <= sides; v++) {
          const a = rot + (v / sides) * Math.PI * 2;
          const vx = Math.cos(a) * sealR;
          const vy = Math.sin(a) * sealR - 1;
          if (v === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.stroke();
      }
    } else if (targetStage === 7) {
      // Stage VII (Tempest Sovereign): twin helical gale funnels whipping skyward + thunderhead arcs
      const funnelH = 60 + charge * 110 + burst * 120;
      for (let hIdx = 0; hIdx < 2; hIdx++) {
        ctx.strokeStyle = hIdx === 0 ? col : secCol;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.75 + charge * 0.25;
        ctx.beginPath();
        for (let k = 0; k <= 24; k++) {
          const t = k / 24;
          const rad = (9 + t * (18 + charge * 16 + burst * 20));
          const ang = timeSec * 12 + hIdx * Math.PI + t * 8.5;
          const px = Math.cos(ang) * rad;
          const py = 12 - t * funnelH;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      // Vertical lightning strikes down the funnel
      const seed = Math.floor(timeSec * 26);
      for (let b = 0; b < 3; b++) {
        let bx = Math.sin(seed * 5 + b * 11) * 14;
        let by = -funnelH * 0.75;
        for (let seg = 1; seg <= 4; seg++) {
          const nx = bx * 0.55 + Math.sin(seed * 9 + seg * 7 + b) * 5;
          const ny = by + (funnelH * 0.75 + 10) / 4;
          drawPixelLine(ctx, bx, by, nx, ny, 1, seg % 2 === 0 ? '#ffffff' : secCol);
          bx = nx;
          by = ny;
        }
      }
    } else if (targetStage === 8) {
      // Stage VIII (Chronos Fracture): locking concentric clockwork dials & 6 converging temporal shards
      const dialR = 26 + (1 - charge) * 14 + burst * 28;
      ctx.globalAlpha = 0.8 + burst * 0.2;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -1, dialR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = secCol;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, -1, dialR * 0.68, 0, Math.PI * 2);
      ctx.stroke();

      for (let t = 0; t < 12; t++) {
        const a = (t / 12) * Math.PI * 2 + timeSec * (2.5 - charge * 2.0);
        drawPixelLine(
          ctx,
          Math.cos(a) * dialR * 0.85,
          Math.sin(a) * dialR * 0.85 - 1,
          Math.cos(a) * dialR * 1.05,
          Math.sin(a) * dialR * 1.05 - 1,
          1,
          '#ffffff'
        );
      }

      for (let sIdx = 0; sIdx < 6; sIdx++) {
        const a = timeSec * 3.2 + (sIdx / 6) * Math.PI * 2;
        const dist = (34 - charge * 22 + burst * 34);
        const sx = Math.cos(a) * dist;
        const sy = Math.sin(a) * dist - 1;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(a + Math.PI / 4);
        ctx.fillStyle = sIdx % 2 === 0 ? secCol : '#ffffff';
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();
      }
    } else if (targetStage === 9) {
      // Stage IX (Abyssal Nova): collapsing relativistic accretion vortex + blinding vertical polar beams
      const jetH = 65 + charge * 130 + burst * 145;
      const beamW = 4 + charge * 7 + burst * 16;
      const beamGrad = ctx.createLinearGradient(0, -jetH, 0, jetH * 0.35);
      beamGrad.addColorStop(0, 'rgba(255, 31, 122, 0)');
      beamGrad.addColorStop(0.55, col);
      beamGrad.addColorStop(0.75, '#ffffff');
      beamGrad.addColorStop(1, 'rgba(255, 31, 122, 0)');
      ctx.globalAlpha = 0.45 + charge * 0.45 + burst * 0.5;
      ctx.fillStyle = beamGrad;
      ctx.fillRect(-beamW * 0.5, -jetH, beamW, jetH * 1.35);

      ctx.save();
      ctx.rotate(-0.3);
      ctx.scale(1, 0.35);
      for (let ring = 0; ring < 3; ring++) {
        const r = (18 + ring * 9) * (1 - charge * 0.35) + burst * 28;
        ctx.strokeStyle = ring === 0 ? '#ffffff' : ring === 1 ? col : secCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      for (let i = 0; i < 18; i++) {
        const life = (timeSec * (2.6 + charge * 2.0) + i / 18) % 1;
        const a = i * 1.9 + life * 4.5;
        const dist = (42 + burst * 28) * (1 - life);
        ctx.globalAlpha = Math.sin(life * Math.PI);
        fillPixel(ctx, Math.cos(a) * dist, Math.sin(a) * dist - 1, i % 2 === 0 ? col : '#ffffff');
      }
    } else {
      // Stage X (Scarlet Zenith): unfurling cosmic crimson ribbon banners + towering starlight pillar + constellations
      const pillarH = 72 + charge * 150 + burst * 170;
      const pillarW = 12 + charge * 24 + burst * 36;
      const pillarGrad = ctx.createLinearGradient(0, 14, 0, -pillarH);
      pillarGrad.addColorStop(0, '#ffffff');
      pillarGrad.addColorStop(0.25, secCol);
      pillarGrad.addColorStop(0.6, col);
      pillarGrad.addColorStop(1, 'rgba(255, 20, 57, 0)');
      ctx.globalAlpha = Math.min(0.95, 0.32 + charge * 0.55 + burst * 0.65);
      ctx.fillStyle = pillarGrad;
      ctx.beginPath();
      ctx.moveTo(-pillarW * 0.65, 14);
      ctx.lineTo(-pillarW * 0.18, -pillarH);
      ctx.lineTo(pillarW * 0.18, -pillarH);
      ctx.lineTo(pillarW * 0.65, 14);
      ctx.closePath();
      ctx.fill();

      // Unfurling scarlet-white zenith banners anchored to upper back, rotating with spine & trailing behind facing
      const spineDx = player.rig.neck.x - player.rig.pelvis.x;
      const spineDy = player.rig.neck.y - player.rig.pelvis.y;
      const spineLen = Math.hypot(spineDx, spineDy) || 1;
      const spineAngle = Math.atan2(spineDx / spineLen, -(spineDy / spineLen));
      const facing = (player.rig.facing ?? player.facing ?? 1) < 0 ? -1 : 1;

      ctx.save();
      ctx.translate(player.rig.neck.x - cx, player.rig.neck.y - cy);
      ctx.rotate(spineAngle);
      for (let layer = 0; layer < 2; layer++) {
        for (let b = 0; b < 3; b++) {
          const span = (16 + charge * 20 + burst * 26 + b * 5.5) * (layer === 0 ? 0.92 : 1.05);
          const wave = Math.sin(timeSec * 14 - b * 1.1 + layer * 0.8) * 3.5;
          const lift = -10 + b * 6 + layer * 2 + wave;
          ctx.globalAlpha = (layer === 0 ? 0.56 : 0.76) - b * 0.14;
          ctx.fillStyle = b === 0 ? '#fff5d6' : col;
          ctx.beginPath();
          ctx.moveTo(-facing * 1.2, layer * 1.4 + b * 1.2);
          ctx.quadraticCurveTo(-facing * span * 0.55, lift - 4, -facing * span, lift + wave * 0.6);
          ctx.quadraticCurveTo(-facing * span * 0.55, lift + 4, -facing * 1.2, layer * 1.4 + 2.8 + b * 1.2);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();

      // Starlight 4-point sparkles ascending inside pillar
      for (let i = 0; i < 12; i++) {
        const life = (timeSec * (2.2 + charge * 2.0) + i / 12) % 1;
        const sx = Math.sin(i * 4.1 + timeSec * 5) * (pillarW * 0.55);
        const sy = 10 - life * pillarH * 0.75;
        ctx.globalAlpha = (1 - life) * 0.95;
        fillPixel(ctx, sx, sy, '#ffffff');
        fillPixel(ctx, sx - 1, sy, col);
        fillPixel(ctx, sx + 1, sy, col);
      }
    }

    ctx.restore();
  }

  private drawRedScarf(
    ctx: CanvasRenderingContext2D,
    scarf: OverlayScarfView,
    stage: EvolutionStage,
    speed: number,
    timeSec: number,
    scarfColor: 'red' | CloneScarfStyle = 'red'
  ): void {
    const nodes = scarf.nodes;
    const n = nodes ? nodes.length : 0;
    if (n < 2) return;

    const stageMeta = EVOLUTION_STAGES[stage];
    const palettes: Record<
      'red' | CloneScarfStyle,
      { bright: string; core: string; shadow: string; glowA: string; glowB: string }
    > = {
      red: {
        bright: stage === 10 ? '#ff3352' : stage === 3 ? '#ff4250' : '#e31c25',
        core: stage === 10 ? '#ff1439' : stage === 3 ? '#e61c2b' : '#ba121b',
        shadow: stage === 3 || stage === 10 ? '#8f0a16' : '#780910',
        glowA: stage === 10 ? '#ff1439' : '#ff2436',
        glowB: stage === 10 ? '#fff5d6' : '#ff5c6a',
      },
      blue: {
        bright: stage === 10 ? '#5ce1ff' : stage === 3 ? '#4dc4ff' : '#38a8ff',
        core: stage === 10 ? '#2498ff' : stage === 3 ? '#1e7eff' : '#1668e6',
        shadow: stage === 3 || stage === 10 ? '#0b3e96' : '#0a2f7a',
        glowA: stage === 10 ? '#24b4ff' : '#2e8bff',
        glowB: stage === 10 ? '#e0faff' : '#7ad7ff',
      },
      cyan: {
        bright: '#72f7ff',
        core: '#1fd6f2',
        shadow: '#0c6882',
        glowA: '#2eeeff',
        glowB: '#dffeff',
      },
      violet: {
        bright: '#cc7aff',
        core: '#9338ff',
        shadow: '#4a128f',
        glowA: '#a84dff',
        glowB: '#f0d6ff',
      },
      gold: {
        bright: '#ffe066',
        core: '#f2a922',
        shadow: '#8f550a',
        glowA: '#ffbe2e',
        glowB: '#fff6d1',
      },
      emerald: {
        bright: '#66ff9e',
        core: '#22cf6b',
        shadow: '#0c6632',
        glowA: '#35e67a',
        glowB: '#d9ffe8',
      },
      silver: {
        bright: '#ffffff',
        core: '#c2d8f0',
        shadow: '#5d728a',
        glowA: '#dcecff',
        glowB: '#ffffff',
      },
    };
    const pal = palettes[scarfColor] ?? palettes.red;
    const brightEdge = pal.bright;
    const coreCrimson = pal.core;
    const shadowFold = pal.shadow;
    const stageRim = stage > 0 ? stageMeta.secondaryColor : null;

    // Stage 3 & Stage 10: incandescent scarf outer glow
    if (stage === 3 || stage === 10) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (stage === 10 ? 0.56 : 0.42) + 0.14 * Math.sin(timeSec * 20);
      for (let i = 0; i < n - 1; i++) {
        const a = nodes[i];
        const b = nodes[i + 1];
        drawPixelLine(ctx, a.x, a.y - 1, b.x, b.y - 1, 2, pal.glowA);
        drawPixelLine(ctx, a.x, a.y + 1, b.x, b.y + 1, 1, pal.glowB);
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
    if (vfx.kiSparks) {
      this.drawParticles(ctx, vfx.kiSparks);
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
      // Ultimate Charged Beam Wave: layered sheath, tapered plasma, helical ki, crawling arcs,
      // traveling shock bands, muzzle bell and a blooming impact.
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const angle = Math.atan2(dy, dx);
      const coreColor = beam.coreColor ?? '#ffffff';
      const segs = Math.max(16, Math.min(72, Math.floor(len / 8)));
      const halfAt = (u: number): number =>
        w * (0.5 + 0.36 * Math.exp(-u * 3.2)) * (1 + 0.05 * Math.sin(u * 24 - timeSec * 20));

      // 1. Soft outer atmosphere: three nested halos
      for (const [wm, a] of [[4.6, 0.1], [3.0, 0.16], [1.9, 0.28]] as const) {
        ctx.strokeStyle = beam.color;
        ctx.globalAlpha = beam.alpha * a;
        ctx.lineWidth = w * wm;
        ctx.beginPath();
        ctx.moveTo(beam.x0, beam.y0);
        ctx.lineTo(beam.x1, beam.y1);
        ctx.stroke();
      }

      // 2. Tapered plasma sheath
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const off = halfAt(u) * 1.25 + w * 0.12 * Math.sin(u * 17 - timeSec * 16);
        const px = beam.x0 + dx * u + nx * off;
        const py = beam.y0 + dy * u + ny * off;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = segs; i >= 0; i--) {
        const u = i / segs;
        const off = halfAt(u) * 1.25 + w * 0.12 * Math.sin(u * 17 - timeSec * 16);
        ctx.lineTo(beam.x0 + dx * u - nx * off, beam.y0 + dy * u - ny * off);
      }
      ctx.closePath();
      ctx.fillStyle = beam.color;
      ctx.globalAlpha = beam.alpha * 0.42;
      ctx.fill();

      // 3. Bright inner column
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const off = halfAt(u) * 0.8;
        const px = beam.x0 + dx * u + nx * off;
        const py = beam.y0 + dy * u + ny * off;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = segs; i >= 0; i--) {
        const u = i / segs;
        const off = halfAt(u) * 0.8;
        ctx.lineTo(beam.x0 + dx * u - nx * off, beam.y0 + dy * u - ny * off);
      }
      ctx.closePath();
      ctx.fillStyle = coreColor;
      ctx.globalAlpha = beam.alpha * 0.42;
      ctx.fill();

      // 4. Blinding white-hot core
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const off = halfAt(u) * 0.34;
        const px = beam.x0 + dx * u + nx * off;
        const py = beam.y0 + dy * u + ny * off;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = segs; i >= 0; i--) {
        const u = i / segs;
        const off = halfAt(u) * 0.34;
        ctx.lineTo(beam.x0 + dx * u - nx * off, beam.y0 + dy * u - ny * off);
      }
      ctx.closePath();
      ctx.fillStyle = coreColor;
      ctx.globalAlpha = beam.alpha * 0.95;
      ctx.fill();

      // 5. Twin counter-rotating ki helices, with a colored under-glow
      const helixSegs = Math.max(14, Math.min(56, Math.floor(len / 9)));
      for (const phase of [0, Math.PI]) {
        for (const pass of [0, 1]) {
          ctx.strokeStyle = pass === 0 ? beam.color : '#ffffff';
          ctx.globalAlpha = beam.alpha * (pass === 0 ? 0.38 : 0.82);
          ctx.lineWidth = Math.max(1.1, w * (pass === 0 ? 0.3 : 0.15));
          ctx.beginPath();
          for (let i = 0; i <= helixSegs; i++) {
            const u = i / helixSegs;
            const amp = halfAt(u) * 1.02 * Math.sin(u * 22 - timeSec * 34 + phase);
            const px = beam.x0 + dx * u + nx * amp;
            const py = beam.y0 + dy * u + ny * amp;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }

      // 6. Energy bands traveling down the barrel
      for (let k = 0; k < 5; k++) {
        const u = (timeSec * 2.0 + k * 0.2) % 1;
        if (u > 0.94) continue;
        const half = halfAt(u) * 1.05;
        const cx = beam.x0 + dx * u;
        const cy = beam.y0 + dy * u;
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = beam.alpha * (1 - u) * 0.55;
        ctx.lineWidth = Math.max(1, w * 0.16);
        ctx.beginPath();
        ctx.moveTo(cx - nx * half, cy - ny * half);
        ctx.lineTo(cx + nx * half, cy + ny * half);
        ctx.stroke();
      }

      // 7. Crackling arcs crawling along the shaft
      for (let arcIdx = 0; arcIdx < 3; arcIdx++) {
        const tick = Math.floor(timeSec * 30) + arcIdx * 17;
        ctx.strokeStyle = arcIdx === 0 ? '#ffffff' : beam.color;
        ctx.globalAlpha = beam.alpha * 0.5;
        ctx.lineWidth = Math.max(0.8, w * 0.09);
        ctx.beginPath();
        for (let i = 0; i <= 14; i++) {
          const u = i / 14;
          const env = Math.sin(u * Math.PI);
          const jitter = Math.sin(tick * 1.7 + i * 8.3 + arcIdx * 2.1) * (0.35 + 0.9 * env);
          const px = beam.x0 + dx * u + nx * halfAt(u) * jitter;
          const py = beam.y0 + dy * u + ny * halfAt(u) * jitter;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // 8. Muzzle bell: rings racing out of the hands
      for (let k = 0; k < 3; k++) {
        const u = (timeSec * 2.6 + k / 3) % 1;
        const dist = w * (0.4 + u * 3.0);
        const cx = beam.x0 + ux * dist;
        const cy = beam.y0 + uy * dist;
        const rad = w * (0.9 + u * 2.1);
        ctx.strokeStyle = k === 0 ? '#ffffff' : beam.color;
        ctx.globalAlpha = beam.alpha * (1 - u) * 0.5;
        ctx.lineWidth = Math.max(1, w * 0.14);
        ctx.beginPath();
        ctx.ellipse(cx, cy, w * 0.16, rad, angle, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 9. Origin flare + eight-point star
      const flare = ctx.createRadialGradient(beam.x0, beam.y0, 0.5, beam.x0, beam.y0, w * 4.4);
      flare.addColorStop(0, '#ffffff');
      flare.addColorStop(0.32, coreColor);
      flare.addColorStop(0.62, beam.color);
      flare.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = beam.alpha;
      ctx.fillStyle = flare;
      ctx.beginPath();
      ctx.arc(beam.x0, beam.y0, w * 4.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = beam.alpha * 0.6;
      ctx.lineWidth = Math.max(0.8, w * 0.1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 + timeSec * 1.4;
        const lenK = w * (1.5 + 0.75 * Math.sin(timeSec * 26 + k * 1.7));
        ctx.moveTo(beam.x0 + Math.cos(a) * w * 0.5, beam.y0 + Math.sin(a) * w * 0.5);
        ctx.lineTo(beam.x0 + Math.cos(a) * lenK, beam.y0 + Math.sin(a) * lenK);
      }
      ctx.stroke();

      // 10. Impact bloom: rings and eight radiating spikes
      for (let k = 0; k < 2; k++) {
        ctx.strokeStyle = k === 0 ? '#ffffff' : beam.color;
        ctx.globalAlpha = beam.alpha * (0.55 - k * 0.2);
        ctx.lineWidth = Math.max(1, w * (0.18 - k * 0.06));
        ctx.beginPath();
        ctx.arc(beam.x1, beam.y1, w * (1.35 + k * 1.15) * (1 + 0.06 * Math.sin(timeSec * 50 + k)), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = beam.alpha * 0.78;
      ctx.lineWidth = Math.max(0.9, w * 0.12);
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4 + timeSec * 2.1;
        const lenK = w * (1.6 + 0.8 * Math.sin(timeSec * 31 + k * 2.3));
        ctx.moveTo(beam.x1 + Math.cos(a) * w * 0.4, beam.y1 + Math.sin(a) * w * 0.4);
        ctx.lineTo(beam.x1 + Math.cos(a) * lenK, beam.y1 + Math.sin(a) * lenK);
      }
      ctx.stroke();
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

    // Counter-rotating orbital containment rings
    for (let ring = 0; ring < 3; ring++) {
      const rr = r * (1.35 + ring * 0.55);
      const spin = timeSec * (1.6 + ring * 0.7) * (ring % 2 === 0 ? 1 : -1);
      ctx.strokeStyle = ring === 1 ? '#ffffff' : col;
      ctx.globalAlpha = 0.3 * sphere.charge;
      ctx.lineWidth = Math.max(0.7, 0.9 - ring * 0.15);
      ctx.beginPath();
      ctx.ellipse(sphere.x, sphere.y, rr, rr * (0.42 + ring * 0.08), spin, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Spiral motes drawn into the core
    for (let i = 0; i < 7; i++) {
      const a = timeSec * 3.4 + i * 0.897;
      const d = r * (2.4 - ((timeSec * 1.6 + i * 0.13) % 1) * 1.9);
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : col;
      ctx.globalAlpha = 0.85 * sphere.charge;
      ctx.beginPath();
      ctx.arc(sphere.x + Math.cos(a) * d, sphere.y + Math.sin(a) * d, 0.8 + (i % 2) * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Short crackling discharge arcs around the growing orb
    for (let arcIdx = 0; arcIdx < 2; arcIdx++) {
      const tick = Math.floor(timeSec * 26) + arcIdx * 19;
      ctx.strokeStyle = arcIdx === 0 ? col : '#ffffff';
      ctx.globalAlpha = 0.55 * sphere.charge;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        const a = timeSec * 2.6 + arcIdx * Math.PI + u * 2.2;
        const d = r * (2.2 - u * 1.5) + Math.sin(tick * 1.9 + i * 7.1 + arcIdx) * r * 0.3;
        const px = sphere.x + Math.cos(a) * d;
        const py = sphere.y + Math.sin(a) * d;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Four-point core star
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.6 * sphere.charge;
    ctx.lineWidth = Math.max(0.8, r * 0.06);
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + timeSec * 1.8;
      const lenK = r * (1.25 + 0.3 * Math.sin(timeSec * 30 + k * 1.9));
      ctx.moveTo(sphere.x + Math.cos(a) * r * 0.25, sphere.y + Math.sin(a) * r * 0.25);
      ctx.lineTo(sphere.x + Math.cos(a) * lenK, sphere.y + Math.sin(a) * lenK);
    }
    ctx.stroke();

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

  private drawFriezaSupernovaVFX(
    ctx: CanvasRenderingContext2D,
    orb: NonNullable<OverlayVFX['friezaOrbs']>[number],
    timeSec: number
  ): void {
    const pulse = 0.95 + 0.08 * Math.sin(timeSec * 22);
    const r = orb.radius * pulse;
    ctx.save();
    ctx.translate(orb.x, orb.y);
    ctx.globalCompositeOperation = 'lighter';

    // Deep crimson-orange solar corona
    const grad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.85);
    grad.addColorStop(0, '#fff7cc');
    grad.addColorStop(0.28, '#ffaa1d');
    grad.addColorStop(0.62, 'rgba(255, 48, 12, 0.85)');
    grad.addColorStop(1, 'rgba(180, 10, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.85, 0, Math.PI * 2);
    ctx.fill();

    // Jagged solar prominence flare spikes
    ctx.strokeStyle = '#ff6d1f';
    ctx.lineWidth = Math.max(1.2, r * 0.09);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + timeSec * 2.4;
      const len = r * (1.15 + 0.32 * Math.sin(timeSec * 14 + k * 2.1));
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }

    // Swirling dark-crimson Death Ball plasma veins inside the sphere
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(72, 6, 14, 0.75)';
    ctx.lineWidth = Math.max(1.2, r * 0.08);
    for (let v = 0; v < 3; v++) {
      const a0 = timeSec * 3.1 + (v * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.45 + v * 0.16), a0, a0 + 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawKiBlastVFX(
    ctx: CanvasRenderingContext2D,
    kb: NonNullable<OverlayVFX['kiBlasts']>[number],
    timeSec: number
  ): void {
    const spd = Math.hypot(kb.vx, kb.vy) || 1;
    const angle = Math.atan2(kb.vy / spd, kb.vx / spd);
    const phase = (kb.seed % 997) * 0.017;
    const t = timeSec + phase;
    const pulse = 0.88 + 0.14 * Math.sin(t * 38) + 0.05 * Math.sin(t * 77);
    const r = kb.radius * pulse * (kb.heavy ? 1.15 : 1);
    const tailLen = r * (5.2 + Math.min(4, spd / 220));
    const wave = Math.sin(t * 26) * r * 0.55;

    ctx.save();
    ctx.translate(kb.x, kb.y);
    ctx.rotate(angle);
    ctx.globalCompositeOperation = 'lighter';

    // Soft outer aura
    const aura = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 3.2);
    aura.addColorStop(0, 'rgba(255, 244, 190, 0.34)');
    aura.addColorStop(0.45, 'rgba(255, 206, 64, 0.16)');
    aura.addColorStop(1, 'rgba(255, 150, 20, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r * 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Layered comet tail: amber sheath around a white-hot core
    const outer = ctx.createLinearGradient(r, 0, -tailLen, 0);
    outer.addColorStop(0, 'rgba(255, 224, 110, 0.92)');
    outer.addColorStop(0.35, 'rgba(255, 190, 52, 0.55)');
    outer.addColorStop(1, 'rgba(255, 140, 10, 0)');
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.moveTo(r * 0.9, 0);
    ctx.quadraticCurveTo(r * 0.1, -r * 0.85 + wave * 0.35, -tailLen, wave);
    ctx.quadraticCurveTo(r * 0.1, r * 0.85 + wave * 0.35, r * 0.9, 0);
    ctx.closePath();
    ctx.fill();

    const inner = ctx.createLinearGradient(r * 0.8, 0, -tailLen * 0.52, 0);
    inner.addColorStop(0, 'rgba(255, 255, 245, 0.95)');
    inner.addColorStop(0.5, 'rgba(255, 240, 150, 0.55)');
    inner.addColorStop(1, 'rgba(255, 210, 80, 0)');
    ctx.fillStyle = inner;
    ctx.beginPath();
    ctx.moveTo(r * 0.85, 0);
    ctx.quadraticCurveTo(0, -r * 0.34, -tailLen * 0.52, wave * 0.55);
    ctx.quadraticCurveTo(0, r * 0.34, r * 0.85, 0);
    ctx.closePath();
    ctx.fill();

    // Leading pressure cap
    ctx.strokeStyle = `rgba(255, 255, 235, ${0.55 * pulse})`;
    ctx.lineWidth = Math.max(0.6, r * 0.14);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.55, -0.9, 0.9);
    ctx.stroke();

    // White-hot head
    const head = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.8);
    head.addColorStop(0, '#ffffff');
    head.addColorStop(0.35, '#fff8d0');
    head.addColorStop(0.62, kb.color);
    head.addColorStop(1, 'rgba(255, 170, 20, 0)');
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Rotating four-point flare
    const flare = r * (kb.heavy ? 3.4 : 2.3);
    ctx.strokeStyle = `rgba(255, 255, 230, ${0.32 + 0.12 * Math.sin(t * 30)})`;
    ctx.lineWidth = Math.max(0.5, r * 0.1);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = Math.PI * 0.25 + t * 0.6 + (k * Math.PI) / 2;
      ctx.moveTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
      ctx.lineTo(Math.cos(a) * flare, Math.sin(a) * flare);
    }
    ctx.stroke();

    // Orbiting ki motes
    for (let k = 0; k < 3; k++) {
      const a = t * 7 + (k * Math.PI * 2) / 3;
      const d = r * (1.15 + 0.25 * Math.sin(t * 13 + k));
      const mote = r * 0.17 * (kb.heavy ? 1.4 : 1);
      ctx.fillStyle = k === 0 ? '#fff9cf' : '#ffd24a';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d, mote, 0, Math.PI * 2);
      ctx.fill();
    }

    if (kb.heavy) {
      ctx.strokeStyle = `rgba(255, 246, 190, ${0.35 * pulse})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawKiMuzzleVFX(
    ctx: CanvasRenderingContext2D,
    mz: NonNullable<OverlayVFX['kiMuzzles']>[number],
    timeSec: number
  ): void {
    const k = clamp01(mz.age / Math.max(0.001, mz.maxAge));
    const fade = (1 - k) * (1 - k);
    if (fade <= 0.01) return;
    const t = timeSec + (mz.seed % 251) * 0.01;
    const r = mz.radius * (0.55 + k * 1.1);

    ctx.save();
    ctx.translate(mz.x, mz.y);
    ctx.rotate(mz.angle);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade;

    // Forward burst flash
    const flash = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.2);
    flash.addColorStop(0, 'rgba(255, 255, 240, 0.95)');
    flash.addColorStop(0.35, 'rgba(255, 236, 140, 0.7)');
    flash.addColorStop(1, 'rgba(255, 170, 30, 0)');
    ctx.fillStyle = flash;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Six-ray star, biased forward
    ctx.strokeStyle = 'rgba(255, 250, 220, 0.9)';
    ctx.lineWidth = Math.max(0.6, r * 0.12);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + t * 2.2;
      const len = r * (i % 2 === 0 ? 1.9 : 1.05);
      ctx.moveTo(Math.cos(a) * r * 0.35, Math.sin(a) * r * 0.35);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    }
    ctx.stroke();

    // Expanding muzzle ring
    ctx.strokeStyle = `rgba(255, 240, 170, ${0.65 * fade})`;
    ctx.lineWidth = Math.max(0.6, r * 0.14);
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.9 + k * 1.7), -1.15, 1.15);
    ctx.stroke();
    ctx.restore();
  }

  private drawKiImpactVFX(
    ctx: CanvasRenderingContext2D,
    im: NonNullable<OverlayVFX['kiImpacts']>[number],
    timeSec: number
  ): void {
    const k = clamp01(im.age / Math.max(0.001, im.maxAge));
    const fade = 1 - k;
    if (fade <= 0.01) return;
    const t = timeSec + (im.seed % 313) * 0.013;
    const r = im.radius * (0.7 + k * (im.heavy ? 3.4 : 2.7));

    ctx.save();
    ctx.translate(im.x, im.y);
    ctx.globalCompositeOperation = 'lighter';

    // Hot core flash, collapsing as the shell expands
    const core = im.radius * (0.55 + fade * 0.9) * (im.heavy ? 1.25 : 1);
    const flash = ctx.createRadialGradient(0, 0, 0, 0, 0, core * 2.2);
    flash.addColorStop(0, `rgba(255, 255, 250, ${0.95 * fade * fade})`);
    flash.addColorStop(0.4, `rgba(255, 236, 140, ${0.7 * fade * fade})`);
    flash.addColorStop(1, 'rgba(255, 150, 20, 0)');
    ctx.fillStyle = flash;
    ctx.beginPath();
    ctx.arc(0, 0, core * 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Twin shock shells
    ctx.lineWidth = Math.max(0.7, im.radius * 0.16 * fade);
    ctx.strokeStyle = `rgba(255, 250, 220, ${0.8 * fade})`;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 200, 80, ${0.45 * fade})`;
    ctx.lineWidth = Math.max(0.6, im.radius * 0.1 * fade);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
    ctx.stroke();

    // Radial ki spikes
    const rays = im.heavy ? 14 : 10;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(0.6, im.radius * 0.12);
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + t * 0.9;
      const len = r * (0.35 + 0.45 * ((i * 37 + (im.seed & 15)) % 7) / 7);
      ctx.strokeStyle = i % 3 === 0 ? `rgba(255, 255, 255, ${0.7 * fade})` : `rgba(255, 205, 90, ${0.55 * fade})`;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.12, Math.sin(a) * r * 0.12);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }

    if (im.heavy) {
      ctx.strokeStyle = `rgba(255, 246, 190, ${0.35 * fade})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawDiscVFX(
    ctx: CanvasRenderingContext2D,
    disc: NonNullable<OverlayVFX['discs']>[number],
    timeSec: number
  ): void {
    const r = disc.radius;
    ctx.save();
    ctx.translate(disc.x, disc.y);
    ctx.globalCompositeOperation = 'lighter';

    const grad = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.45);
    grad.addColorStop(0, 'rgba(255, 255, 225, 0.98)');
    grad.addColorStop(0.55, 'rgba(255, 224, 56, 0.85)');
    grad.addColorStop(1, 'rgba(255, 180, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.45, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Spinning saw-tooth ki edge
    const spin = timeSec * 28;
    ctx.strokeStyle = '#fffce0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2 + spin;
      const tooth = i % 2 === 0 ? 1.08 : 0.92;
      const px = Math.cos(a) * r * tooth;
      const py = Math.sin(a) * r * 0.28 * tooth;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  private drawMeteorVFX(
    ctx: CanvasRenderingContext2D,
    meteor: NonNullable<OverlayVFX['meteors']>[number],
    timeSec: number
  ): void {
    const speed = Math.hypot(meteor.vx, meteor.vy) || 1;
    const dx = meteor.vx / speed;
    const dy = meteor.vy / speed;
    const angle = Math.atan2(dy, dx);
    const r = meteor.radius;
    const tailLen = r * 11;

    ctx.save();
    ctx.translate(meteor.x, meteor.y);
    ctx.rotate(angle);

    // 1. Long tapered atmospheric entry plasma & smoke wake
    ctx.globalCompositeOperation = 'lighter';
    const tailGrad = ctx.createLinearGradient(r * 0.8, 0, -tailLen, 0);
    tailGrad.addColorStop(0, 'rgba(255, 250, 210, 0.95)');
    tailGrad.addColorStop(0.18, 'rgba(255, 136, 30, 0.82)');
    tailGrad.addColorStop(0.55, 'rgba(220, 48, 12, 0.35)');
    tailGrad.addColorStop(1, 'rgba(120, 20, 10, 0)');
    ctx.fillStyle = tailGrad;
    ctx.beginPath();
    ctx.moveTo(r * 0.95, 0);
    ctx.quadraticCurveTo(0, -r * 1.55, -tailLen, -r * 0.35);
    ctx.lineTo(-tailLen, r * 0.35);
    ctx.quadraticCurveTo(0, r * 1.55, r * 0.95, 0);
    ctx.closePath();
    ctx.fill();

    // 2. White-hot bow shock crescent at the leading nose
    ctx.strokeStyle = '#fff9d6';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.15, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();

    // 3. Craggy molten asteroid boulder core
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#2d1c18';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const crag = r * (0.82 + 0.22 * Math.sin(i * 2.7 + meteor.age * 3));
      const px = Math.cos(a) * crag;
      const py = Math.sin(a) * crag;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // 4. Glowing magma fissures & leading heat rim
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#ff6a1a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, -r * 0.3);
    ctx.lineTo(r * 0.5, r * 0.1);
    ctx.moveTo(-r * 0.2, r * 0.4);
    ctx.lineTo(r * 0.4, -r * 0.25);
    ctx.stroke();

    // 5. Trailing incandescent sparks
    for (let k = 0; k < 5; k++) {
      const t = ((timeSec * 8 + k * 0.23) % 1);
      const sx = -r * (1.2 + t * 8.5);
      const sy = Math.sin(k * 4.1 + timeSec * 14) * r * (0.5 + t * 0.9);
      ctx.fillStyle = k % 2 === 0 ? '#ffd56b' : '#ff6f24';
      ctx.globalAlpha = 1 - t;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.restore();
  }

  private drawPortalVFX(
    ctx: CanvasRenderingContext2D,
    portal: NonNullable<OverlayVFX['portals']>[number],
    timeSec: number
  ): void {
    const r = portal.radius * (0.94 + 0.06 * Math.sin(timeSec * 10));
    ctx.save();
    ctx.translate(portal.x, portal.y);

    const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 1.4);
    grad.addColorStop(0, portal.coreColor);
    grad.addColorStop(0.45, portal.color);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.78, r * 1.35, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = portal.color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.62, r * 1.15, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Electric rotating arcs around the portal rim
    ctx.strokeStyle = portal.coreColor;
    ctx.lineWidth = 1.1;
    for (let k = 0; k < 3; k++) {
      const a0 = timeSec * 5.2 + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.7, r * 1.24, 0, a0, a0 + 0.85);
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
      if (pt.kind === 'ki') {
        // Additive golden spark streaks for ki volleys.
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(0.6, pt.size);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - (pt.vx ?? 0) * 0.055, pt.y - (pt.vy ?? 0) * 0.055);
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
      } else if (pt.kind === 'spark' || pt.kind === 'wind') {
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

      // Screen-space rain streaks stay at true 60 fps even when the cellular tick lags.
      const streakCount = isStorm ? 160 : 100;
      const fallSpeed = isStorm ? 1780 : 1260;
      const fr = (n: number): number => {
        const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return v - Math.floor(v);
      };
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.15;
      for (let i = 0; i < streakCount; i++) {
        const r1 = fr(i + 1);
        const r2 = fr(i + 41.3);
        const y = (((r2 + (timeSec * fallSpeed) / (h + 120)) % 1) * (h + 120)) - 60;
        const x = r1 * (w + 220) - 110 - y * 0.16 + Math.sin(timeSec * 0.9 + i) * 5;
        const len = (isStorm ? 24 : 15) + fr(i + 7.7) * (isStorm ? 18 : 12);
        const alpha = (isStorm ? 0.3 : 0.2) * (0.55 + 0.45 * fr(i + 13.1));
        ctx.strokeStyle = `rgba(198, 222, 255, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len * 0.16, y + len);
        ctx.stroke();
      }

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

      // Screen-space drifting flakes for dense, smooth 60 fps snowfall.
      const fr = (n: number): number => {
        const v = Math.sin(n * 91.7 + 47.3) * 24634.6345;
        return v - Math.floor(v);
      };
      for (let i = 0; i < 72; i++) {
        const r1 = fr(i + 1);
        const r2 = fr(i + 19.7);
        const speed = 70 + fr(i + 31.1) * 90;
        const y = (((r2 + (timeSec * speed) / (h + 90)) % 1) * (h + 90)) - 45;
        const x = r1 * w + Math.sin(timeSec * (0.6 + fr(i + 5.3)) + i) * 16;
        const size = 1 + fr(i + 11.9) * 1.6;
        ctx.fillStyle = `rgba(232, 246, 255, ${0.28 + fr(i + 3.3) * 0.42})`;
        ctx.fillRect(x, y, size, size);
      }
    }

    ctx.restore();
  }

  private nextRand(): number {
    let x = this.rngState | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x;
    return (x >>> 0) / 4294967296;
  }

  private drawBiomeAndTimeBackground(ctx: CanvasRenderingContext2D, state: OverlayRenderState): void {
    // Only render sky/surface atmospheric layers when not deep underground
    const camY = state.cameraY;
    if (camY > 280) return;

    const w = this.width;
    const h = this.height;
    const biome: BiomeId = state.biome ?? 'meadow';
    const dt = Math.min(0.1, Math.max(0.001, state.timeSec - this.lastTimeSec));
    const lerpRate = Math.min(1, dt * 1.8);
    const targetDesert = biome === 'canyon_desert' ? 1 : 0;
    const targetAlpine = biome === 'alpine_glacier' || biome === 'snowy_taiga' ? 1 : 0;
    const targetAurora =
      biome === 'aurora' ||
      biome === 'alpine_glacier' ||
      biome === 'snowy_taiga' ||
      biome === 'exosphere' ||
      biome === 'troposphere' ||
      biome === 'outer_space'
        ? 1
        : 0;
    const targetBarren =
      biome === 'barren' || biome === 'deep_core' || biome === 'lava_sea' || biome === 'caverns' ? 1 : 0;

    this.biomeBlend.desert += (targetDesert - this.biomeBlend.desert) * lerpRate;
    this.biomeBlend.alpine += (targetAlpine - this.biomeBlend.alpine) * lerpRate;
    this.biomeBlend.aurora += (targetAurora - this.biomeBlend.aurora) * lerpRate;
    this.biomeBlend.barren += (targetBarren - this.biomeBlend.barren) * lerpRate;
    const targetHills =
      biome === 'meadow' ||
      biome === 'forest' ||
      biome === 'cherry' ||
      biome === 'bamboo_forest' ||
      biome === 'autumn_woods' ||
      biome === 'swamp' ||
      biome === 'redwood_highlands'
        ? 1
        : 0;
    this.biomeBlend.hills += (targetHills - this.biomeBlend.hills) * lerpRate;
    const hr = biome === 'cherry' ? 128 : biome === 'autumn_woods' ? 124 : biome === 'swamp' ? 46 : 52;
    const hg = biome === 'cherry' ? 84 : biome === 'autumn_woods' ? 74 : biome === 'swamp' ? 78 : 92;
    const hb = biome === 'cherry' ? 112 : biome === 'autumn_woods' ? 52 : biome === 'swamp' ? 68 : 78;
    this.biomeBlend.hillsR += (hr - this.biomeBlend.hillsR) * lerpRate;
    this.biomeBlend.hillsG += (hg - this.biomeBlend.hillsG) * lerpRate;
    this.biomeBlend.hillsB += (hb - this.biomeBlend.hillsB) * lerpRate;
    const tod = ((state.timeOfDay % 1) + 1) % 1;
    const sunElev = Math.sin((tod - 0.25) * Math.PI * 2); // +1 noon, 0 dawn/sunset, -1 midnight
    const surfaceFade = camY <= 140 ? 1 : Math.max(0, 1 - (camY - 140) / 140);
    if (surfaceFade <= 0.01) return;

    ctx.save();

    // --- 1. Time-of-day atmospheric layers ---
    // Dawn (around 0.25): soft rose mist along the horizon
    const dawnDist = Math.abs(tod - 0.25);
    const dawnWeight = Math.max(0, 1 - dawnDist / 0.11);
    if (dawnWeight > 0.01) {
      const roseGrad = ctx.createLinearGradient(0, h * 0.48, 0, h);
      roseGrad.addColorStop(0, 'rgba(244, 168, 184, 0)');
      roseGrad.addColorStop(0.65, `rgba(244, 168, 184, ${(0.075 * dawnWeight * surfaceFade).toFixed(4)})`);
      roseGrad.addColorStop(1, `rgba(255, 204, 182, ${(0.11 * dawnWeight * surfaceFade).toFixed(4)})`);
      ctx.fillStyle = roseGrad;
      ctx.fillRect(0, h * 0.48, w, h * 0.52);
    }

    // Noon (sunElev > 0.35): crisp zenith sunbeams
    const noonWeight = Math.max(0, (sunElev - 0.35) / 0.65);
    if (noonWeight > 0.01 && state.weather !== 'storm' && state.weather !== 'rain') {
      const beamAlpha = 0.045 * noonWeight * surfaceFade;
      const sway = Math.sin(state.timeSec * 0.18) * 18;
      for (let i = 0; i < 4; i++) {
        const bx = w * (0.14 + i * 0.24) + sway * (i % 2 === 0 ? 1 : -0.7);
        const bw = w * (0.07 + (i % 2) * 0.04);
        const beamGrad = ctx.createLinearGradient(bx, 0, bx + bw * 1.4, h * 0.85);
        beamGrad.addColorStop(0, `rgba(255, 248, 224, ${beamAlpha.toFixed(4)})`);
        beamGrad.addColorStop(1, 'rgba(255, 248, 224, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + bw, 0);
        ctx.lineTo(bx + bw * 2.3, h * 0.85);
        ctx.lineTo(bx + bw * 0.9, h * 0.85);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Sunset (around 0.75): warm amber/crimson horizon glow
    const sunsetDist = Math.abs(tod - 0.75);
    const sunsetWeight = Math.max(0, 1 - sunsetDist / 0.12);
    if (sunsetWeight > 0.01) {
      const glowGrad = ctx.createLinearGradient(0, h * 0.38, 0, h);
      glowGrad.addColorStop(0, 'rgba(255, 118, 64, 0)');
      glowGrad.addColorStop(0.6, `rgba(236, 92, 62, ${(0.095 * sunsetWeight * surfaceFade).toFixed(4)})`);
      glowGrad.addColorStop(1, `rgba(255, 168, 76, ${(0.14 * sunsetWeight * surfaceFade).toFixed(4)})`);
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, h * 0.38, w, h * 0.62);
    }

    // Night (sunElev < -0.05): twinkling stars + crescent moon
    const nightWeight = Math.max(0, Math.min(1, (-sunElev - 0.05) / 0.55));
    if (nightWeight > 0.01 && camY < 160) {
      const starAlphaBase = 0.52 * nightWeight * surfaceFade;
      const fr = (n: number): number => {
        const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return v - Math.floor(v);
      };
      for (let i = 0; i < 42; i++) {
        const sx = fr(i + 3.1) * w;
        const sy = fr(i + 17.9) * h * 0.56;
        const twinkle = 0.45 + 0.55 * Math.sin(state.timeSec * (1.4 + fr(i + 7.3) * 2.2) + i * 2.1);
        ctx.fillStyle = `rgba(232, 240, 255, ${(starAlphaBase * twinkle).toFixed(4)})`;
        const s = fr(i + 23.7) > 0.82 ? 2 : 1;
        ctx.fillRect(Math.round(sx), Math.round(sy), s, s);
      }

      // Crescent moon in upper right sky
      const mx = w * 0.82;
      const my = h * 0.16;
      const mr = 14;
      ctx.save();
      ctx.globalAlpha = 0.42 * nightWeight * surfaceFade;
      ctx.fillStyle = '#e8f0ff';
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(mx + 6, my - 3, mr * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // --- 2. Biome atmospheric silhouettes & sky features ---
    // Aurora Borealis: undulating green/cyan/violet sky curtains in aurora/alpine/high-altitude biomes (vivid at dusk/night)
    // Aurora Borealis curtains (smoothly blended across aurora / alpine / space)
    const duskNightBoost = Math.max(nightWeight, sunsetWeight * 0.65, dawnWeight * 0.45);
    const auroraFactor =
      this.biomeBlend.aurora * (biome === 'aurora' ? Math.max(0.35, duskNightBoost) : duskNightBoost);
    if (auroraFactor > 0.02) {
      const auroraAlpha = (0.14 + nightWeight * 0.14) * auroraFactor * surfaceFade;
      const ribbons = 3;
      for (let r = 0; r < ribbons; r++) {
        const baseY = h * (0.14 + r * 0.07);
        const curtainH = h * (0.16 + r * 0.03);
        const grad = ctx.createLinearGradient(0, baseY, 0, baseY + curtainH);
        if (r === 0) {
          grad.addColorStop(0, 'rgba(64, 245, 178, 0)');
          grad.addColorStop(0.45, `rgba(64, 245, 178, ${auroraAlpha.toFixed(4)})`);
          grad.addColorStop(1, 'rgba(64, 245, 178, 0)');
        } else if (r === 1) {
          grad.addColorStop(0, 'rgba(72, 212, 248, 0)');
          grad.addColorStop(0.5, `rgba(72, 212, 248, ${(auroraAlpha * 0.85).toFixed(4)})`);
          grad.addColorStop(1, 'rgba(72, 212, 248, 0)');
        } else {
          grad.addColorStop(0, 'rgba(164, 112, 255, 0)');
          grad.addColorStop(0.5, `rgba(164, 112, 255, ${(auroraAlpha * 0.7).toFixed(4)})`);
          grad.addColorStop(1, 'rgba(164, 112, 255, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, baseY + curtainH);
        const steps = 16;
        for (let i = 0; i <= steps; i++) {
          const px = (i / steps) * w;
          const wave =
            Math.sin(i * 0.55 + state.timeSec * (0.35 + r * 0.12) + r * 1.9 - state.cameraX * 0.0012) * 18 +
            Math.cos(i * 0.9 - state.timeSec * 0.22 + r) * 9;
          ctx.lineTo(px, baseY + wave);
        }
        ctx.lineTo(w, baseY + curtainH);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Distant horizon silhouettes (visible near surface)
    if (camY > -260 && camY < 180) {
      const parallaxX = state.cameraX * 0.12;
      const horizonY = h * 0.82;

      if (this.biomeBlend.hills > 0.01) {
        const hFade = this.biomeBlend.hills * surfaceFade;
        const r = Math.round(this.biomeBlend.hillsR);
        const g = Math.round(this.biomeBlend.hillsG);
        const b = Math.round(this.biomeBlend.hillsB);
        const hillGrad = ctx.createLinearGradient(0, horizonY - 46, 0, horizonY + 18);
        hillGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(0.11 * hFade).toFixed(4)})`);
        hillGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = hillGrad;
        ctx.beginPath();
        ctx.moveTo(0, horizonY + 18);
        const hillSpan = 240;
        const offset = ((parallaxX % hillSpan) + hillSpan) % hillSpan;
        for (let x = -hillSpan; x <= w + hillSpan; x += 24) {
          const wx = x - offset;
          const ridge =
            Math.sin((wx + parallaxX) * 0.014) * 18 +
            Math.cos((wx + parallaxX) * 0.031) * 9;
          ctx.lineTo(x, horizonY - 18 + ridge);
        }
        ctx.lineTo(w, horizonY + 18);
        ctx.closePath();
        ctx.fill();
      }
      if (this.biomeBlend.desert > 0.01) {
        const dFade = this.biomeBlend.desert * surfaceFade;
        // Distant flat-topped mesa silhouettes fading smoothly into the horizon
        const mesaGrad = ctx.createLinearGradient(0, horizonY - 38, 0, horizonY + 18);
        mesaGrad.addColorStop(0, `rgba(128, 72, 42, ${(0.11 * dFade).toFixed(4)})`);
        mesaGrad.addColorStop(1, 'rgba(128, 72, 42, 0)');
        ctx.fillStyle = mesaGrad;
        ctx.beginPath();
        ctx.moveTo(0, horizonY + 18);
        const mesaSpan = 220;
        const offset = ((parallaxX % mesaSpan) + mesaSpan) % mesaSpan;
        for (let x = -mesaSpan; x <= w + mesaSpan; x += mesaSpan) {
          const mx = x - offset;
          ctx.lineTo(mx, horizonY);
          ctx.lineTo(mx + 26, horizonY - 34);
          ctx.lineTo(mx + 96, horizonY - 34);
          ctx.lineTo(mx + 124, horizonY - 8);
          ctx.lineTo(mx + 162, horizonY - 22);
          ctx.lineTo(mx + 196, horizonY - 22);
          ctx.lineTo(mx + mesaSpan, horizonY);
        }
        ctx.lineTo(w, horizonY + 18);
        ctx.closePath();
        ctx.fill();

        // Subtle heat shimmer bands
        ctx.fillStyle = `rgba(255, 214, 150, ${(0.032 * dFade).toFixed(4)})`;
        for (let i = 0; i < 3; i++) {
          const sy = horizonY - 12 + i * 16 + Math.sin(state.timeSec * 2.4 + i * 1.7) * 2.5;
          ctx.fillRect(0, sy, w, 2);
        }
      }
      if (this.biomeBlend.alpine > 0.01) {
        const aFade = this.biomeBlend.alpine * surfaceFade;
        // Jagged snow-capped mountain silhouettes fading smoothly into the horizon
        const alpineGrad = ctx.createLinearGradient(0, horizonY - 60, 0, horizonY + 20);
        alpineGrad.addColorStop(0, `rgba(88, 114, 146, ${(0.11 * aFade).toFixed(4)})`);
        alpineGrad.addColorStop(1, 'rgba(88, 114, 146, 0)');
        ctx.fillStyle = alpineGrad;
        ctx.beginPath();
        ctx.moveTo(0, horizonY + 20);
        const peakSpan = 180;
        const offset = ((parallaxX % peakSpan) + peakSpan) % peakSpan;
        for (let x = -peakSpan; x <= w + peakSpan; x += peakSpan) {
          const mx = x - offset;
          ctx.lineTo(mx, horizonY + 8);
          ctx.lineTo(mx + 52, horizonY - 56);
          ctx.lineTo(mx + 94, horizonY - 18);
          ctx.lineTo(mx + 136, horizonY - 44);
          ctx.lineTo(mx + peakSpan, horizonY + 8);
        }
        ctx.lineTo(w, horizonY + 20);
        ctx.closePath();
        ctx.fill();

        // Subtle pale snow-cap highlight ridge
        ctx.strokeStyle = `rgba(232, 245, 255, ${(0.12 * aFade).toFixed(4)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let x = -peakSpan; x <= w + peakSpan; x += peakSpan) {
          const mx = x - offset;
          ctx.moveTo(mx + 34, horizonY - 34);
          ctx.lineTo(mx + 52, horizonY - 56);
          ctx.lineTo(mx + 68, horizonY - 39);
          ctx.moveTo(mx + 120, horizonY - 28);
          ctx.lineTo(mx + 136, horizonY - 44);
          ctx.lineTo(mx + 150, horizonY - 30);
        }
        ctx.stroke();
      }
      if (this.biomeBlend.barren > 0.01) {
        const bFade = this.biomeBlend.barren * surfaceFade;
        // Smoky ash haze
        const ashGrad = ctx.createLinearGradient(0, h * 0.45, 0, h);
        ashGrad.addColorStop(0, 'rgba(42, 30, 28, 0)');
        ashGrad.addColorStop(1, `rgba(42, 28, 24, ${(0.16 * bFade).toFixed(4)})`);
        ctx.fillStyle = ashGrad;
        ctx.fillRect(0, h * 0.45, w, h * 0.55);
      }
    }

    ctx.restore();
  }

  private updateAndDrawWindRibbons(
    ctx: CanvasRenderingContext2D,
    state: OverlayRenderState,
    dt: number
  ): void {
    const isStorm = state.weather === 'storm';
    const highAlt = state.cameraY < -180;
    const strength = isStorm ? 1.85 : highAlt ? 1.35 : 0.85;
    const spawnRate = isStorm ? 4.2 : highAlt ? 2.4 : 1.15;

    this.windSpawnAccum += dt * spawnRate;
    while (this.windSpawnAccum >= 1) {
      this.windSpawnAccum -= 1;
      for (let i = 0; i < MAX_WIND_RIBBONS; i++) {
        const r = this.windRibbons[i];
        if (!r.active) {
          r.active = true;
          r.x = -60 + this.nextRand() * (this.width * 0.35);
          r.y = 30 + this.nextRand() * (this.height - 60);
          r.vx = (190 + this.nextRand() * 170) * strength;
          r.length = 58 + this.nextRand() * 76 * strength;
          r.amp = 2.5 + this.nextRand() * 4.5;
          r.freq = 0.055 + this.nextRand() * 0.045;
          r.phase = this.nextRand() * Math.PI * 2;
          r.life = 0;
          r.maxLife = 1.2 + this.nextRand() * 1.1;
          r.curlDir = this.nextRand() > 0.5 ? 1 : -1;
          r.curlRadius = 6 + this.nextRand() * 7;
          r.alpha = (isStorm ? 0.28 : 0.16) + this.nextRand() * 0.12;
          break;
        }
      }
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = isStorm ? 1.35 : 1.05;

    for (let i = 0; i < MAX_WIND_RIBBONS; i++) {
      const r = this.windRibbons[i];
      if (!r.active) continue;

      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        continue;
      }

      r.x += r.vx * dt;
      r.y += Math.sin(state.timeSec * 2.2 + r.phase) * 8 * dt;

      const t = r.life / r.maxLife;
      const env = Math.sin(t * Math.PI); // Smooth 0 -> 1 -> 0 fade
      const alpha = r.alpha * env;
      if (alpha <= 0.005) continue;

      ctx.strokeStyle = `rgba(236, 246, 255, ${alpha.toFixed(4)})`;
      ctx.beginPath();

      const segs = 10;
      const tailX = r.x - r.length;
      let prevX = tailX;
      let prevY = r.y + Math.sin(r.phase) * r.amp;
      ctx.moveTo(prevX, prevY);

      for (let s = 1; s <= segs; s++) {
        const u = s / segs;
        const sx = tailX + u * r.length;
        const sy = r.y + Math.sin(u * r.length * r.freq + r.phase + state.timeSec * 3.5) * r.amp * (1 - u * 0.3);
        ctx.lineTo(sx, sy);
        prevX = sx;
        prevY = sy;
      }

      // Graceful spiral/curl at the leading tip
      const curlCenterX = prevX;
      const curlCenterY = prevY - r.curlDir * r.curlRadius;
      const curlTurns = 1.35;
      const curlSteps = 10;
      const startAngle = r.curlDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      for (let c = 1; c <= curlSteps; c++) {
        const ct = c / curlSteps;
        const angle = startAngle - r.curlDir * ct * Math.PI * 2 * curlTurns;
        const rad = r.curlRadius * (1 - ct * 0.72);
        const cx = curlCenterX + Math.cos(angle) * rad;
        const cy = curlCenterY + Math.sin(angle) * rad;
        ctx.lineTo(cx, cy);
      }

      ctx.stroke();
    }

    ctx.restore();
  }

  private updateAndDrawBiomeMotes(
    ctx: CanvasRenderingContext2D,
    state: OverlayRenderState,
    dt: number
  ): void {
    const camY = state.cameraY;
    // Active near surface altitude (-400..+200) with smooth falloff
    const altFactor =
      camY >= -400 && camY <= 200
        ? 1
        : camY < -400
          ? Math.max(0, 1 - (-400 - camY) / 140)
          : Math.max(0, 1 - (camY - 200) / 140);

    let camDx = 0;
    let camDy = 0;
    if (this.hasLastCam) {
      camDx = (state.cameraX - this.lastCamX) * state.zoom * 0.45;
      camDy = (state.cameraY - this.lastCamY) * state.zoom * 0.45;
    }
    this.lastCamX = state.cameraX;
    this.lastCamY = state.cameraY;
    this.hasLastCam = true;

    const biome: BiomeId = state.biome ?? 'meadow';
    const isStorm = state.weather === 'storm';

    if (altFactor > 0.02) {
      const targetRate = (biome === 'canyon_desert' ? 14 : 24) * altFactor * (isStorm ? 1.6 : 1);
      this.moteSpawnAccum += dt * targetRate;
      while (this.moteSpawnAccum >= 1) {
        this.moteSpawnAccum -= 1;
        // For leaf-bearing biomes, probe actual visible tree canopies (Mat.LEAVES = 27, Mat.CHERRY_LEAVES = 52)
        let spawnSx = this.nextRand() * this.width;
        let spawnSy = -12 - this.nextRand() * 24;
        let spawnWx = 0;
        let spawnWy = 0;
        let foundLeafMat = 0;
        const isLeafBiome =
          biome === 'meadow' ||
          biome === 'forest' ||
          biome === 'cherry' ||
          biome === 'bamboo_forest' ||
          biome === 'autumn_woods' ||
          biome === 'swamp' ||
          biome === 'redwood_highlands' ||
          biome === 'aurora' ||
          biome === 'alpine_glacier';

        if (isLeafBiome && state.sampleMat) {
          for (let probe = 0; probe < 8; probe++) {
            const px = this.nextRand() * this.width;
            const py = (0.04 + this.nextRand() * 0.82) * this.height;
            const wx = Math.floor(state.cameraX + (px - this.width * 0.5) / state.zoom);
            const wy = Math.floor(state.cameraY + (py - this.height * 0.5) / state.zoom);
            const mat = state.sampleMat(wx, wy);
            if (mat === 27 || mat === 52 || mat === 53) {
              spawnSx = px;
              spawnSy = py;
              spawnWx = wx + 0.5;
              spawnWy = wy + 0.5;
              foundLeafMat = mat;
              break;
            }
          }
          // Leaves only fall from actual trees in leaf-bearing forest/grove biomes
          if (
            foundLeafMat === 0 &&
            (biome === 'meadow' ||
              biome === 'forest' ||
              biome === 'cherry' ||
              biome === 'bamboo_forest' ||
              biome === 'autumn_woods' ||
              biome === 'redwood_highlands')
          ) {
            continue;
          }
        }

        for (let i = 0; i < MAX_BIOME_MOTES; i++) {
          const m = this.biomeMotes[i];
          if (!m.active) {
            m.active = true;
            m.worldSpace = foundLeafMat !== 0;
            m.landed = false;
            m.restAge = 0;
            m.x = m.worldSpace ? spawnWx : spawnSx;
            m.y = m.worldSpace ? spawnWy : spawnSy;
            m.phase = this.nextRand() * Math.PI * 2;
            m.rot = this.nextRand() * Math.PI * 2;
            m.rotSpeed = (this.nextRand() - 0.5) * 3.2;
            m.colorIdx = (this.nextRand() * 4) | 0;

            if (foundLeafMat === 52 || biome === 'cherry') {
              m.kind = 6;
              m.vx = m.worldSpace ? (isStorm ? 26 : 6) + (this.nextRand() - 0.35) * 7 : (isStorm ? 78 : 16) + (this.nextRand() - 0.35) * 20;
              m.vy = m.worldSpace ? 7 + this.nextRand() * 6 : 20 + this.nextRand() * 20;
              m.size = m.worldSpace ? 0.9 + this.nextRand() * 0.5 : 2.4 + this.nextRand() * 1.6;
              m.freq = 2.2 + this.nextRand() * 1.4;
              m.amp = m.worldSpace ? 5 + this.nextRand() * 5 : 16 + this.nextRand() * 16;
              m.alpha = 0.78 + this.nextRand() * 0.22;
            } else if (foundLeafMat === 53 || biome === 'autumn_woods') {
              m.kind = 7;
              m.vx = m.worldSpace ? (isStorm ? 26 : 6) + (this.nextRand() - 0.35) * 8 : (isStorm ? 78 : 16) + (this.nextRand() - 0.35) * 20;
              m.vy = m.worldSpace ? 7.5 + this.nextRand() * 6 : 22 + this.nextRand() * 20;
              m.size = m.worldSpace ? 0.95 + this.nextRand() * 0.55 : 2.5 + this.nextRand() * 1.6;
              m.freq = 2.0 + this.nextRand() * 1.3;
              m.amp = m.worldSpace ? 5 + this.nextRand() * 5 : 14 + this.nextRand() * 14;
              m.alpha = 0.8 + this.nextRand() * 0.2;
            } else if (biome === 'meadow' || biome === 'bamboo_forest' || biome === 'swamp') {
              m.kind = 0;
              m.vx = m.worldSpace ? (isStorm ? 28 : 6) + (this.nextRand() - 0.3) * 8 : (isStorm ? 85 : 18) + (this.nextRand() - 0.3) * 24;
              m.vy = m.worldSpace ? 8 + this.nextRand() * 7 : 26 + this.nextRand() * 26;
              m.size = m.worldSpace ? 0.9 + this.nextRand() * 0.55 : 2.4 + this.nextRand() * 1.8;
              m.freq = 2.1 + this.nextRand() * 1.4;
              m.amp = m.worldSpace ? 4.5 + this.nextRand() * 5 : 14 + this.nextRand() * 16;
              m.alpha = 0.72 + this.nextRand() * 0.25;
            } else if (biome === 'forest' || biome === 'redwood_highlands') {
              m.kind = this.nextRand() > 0.45 ? 1 : 0;
              m.vx = m.worldSpace ? (isStorm ? 24 : 4) + (this.nextRand() - 0.4) * 6 : (isStorm ? 75 : 12) + (this.nextRand() - 0.4) * 18;
              m.vy = m.worldSpace ? 7 + this.nextRand() * 6 : 22 + this.nextRand() * 24;
              m.size = m.worldSpace ? 0.85 + this.nextRand() * 0.5 : 2.2 + this.nextRand() * 1.6;
              m.freq = 1.8 + this.nextRand() * 1.3;
              m.amp = m.worldSpace ? 3.5 + this.nextRand() * 4 : 10 + this.nextRand() * 12;
              m.alpha = 0.68 + this.nextRand() * 0.25;
            } else if (biome === 'canyon_desert') {
              m.kind = 2;
              m.x = -12;
              m.y = this.nextRand() * this.height;
              m.vx = (isStorm ? 140 : 58) + this.nextRand() * 46;
              m.vy = 6 + (this.nextRand() - 0.5) * 14;
              m.size = 1.4 + this.nextRand() * 1.3;
              m.freq = 1.2 + this.nextRand();
              m.amp = 5 + this.nextRand() * 7;
              m.alpha = 0.35 + this.nextRand() * 0.25;
            } else if (biome === 'alpine_glacier' || biome === 'snowy_taiga') {
              m.kind = 3;
              m.vx = (isStorm ? 90 : 14) + (this.nextRand() - 0.4) * 20;
              m.vy = 32 + this.nextRand() * 34;
              m.size = 1.6 + this.nextRand() * 1.6;
              m.freq = 2.4 + this.nextRand() * 1.5;
              m.amp = 10 + this.nextRand() * 12;
              m.alpha = 0.55 + this.nextRand() * 0.35;
            } else if (
              biome === 'aurora' ||
              biome === 'exosphere' ||
              biome === 'troposphere' ||
              biome === 'outer_space'
            ) {
              m.kind = 4;
              m.y = this.nextRand() * this.height;
              m.vx = (this.nextRand() - 0.5) * 24;
              m.vy = -8 - this.nextRand() * 16;
              m.size = 1.5 + this.nextRand() * 1.5;
              m.freq = 1.5 + this.nextRand();
              m.amp = 8 + this.nextRand() * 10;
              m.alpha = 0.48 + this.nextRand() * 0.34;
            } else {
              m.kind = 5;
              m.vx = (this.nextRand() - 0.45) * 26;
              m.vy = 18 + this.nextRand() * 20;
              m.size = 1.5 + this.nextRand() * 1.5;
              m.freq = 1.6 + this.nextRand();
              m.amp = 8 + this.nextRand() * 10;
              m.alpha = 0.45 + this.nextRand() * 0.3;
            }
            break;
          }
        }
      }
    }

    ctx.save();
    for (let i = 0; i < MAX_BIOME_MOTES; i++) {
      const m = this.biomeMotes[i];
      if (!m.active) continue;

      let drawX: number;
      let drawY: number;
      let fadeMul = 1;
      let sizeScale = 1;

      if (m.worldSpace) {
        if (!m.landed) {
          const prevY = m.y;
          m.x += m.vx * dt + Math.cos(state.timeSec * m.freq + m.phase) * m.amp * dt;
          m.y += m.vy * dt;
          m.rot += m.rotSpeed * dt;
          if (state.sampleMat) {
            const hit = state.sampleMat(Math.floor(m.x), Math.floor(m.y));
            // Land on solid terrain or water (pass through Air=0, Leaves=27, CherryLeaves=52, Wood=25/26, Torch/Walls=49/50/51)
            if (
              hit !== 0 &&
              hit !== 27 &&
              hit !== 52 &&
              hit !== 53 &&
              hit !== 25 &&
              hit !== 26 &&
              hit !== 49 &&
              hit !== 50 &&
              hit !== 51
            ) {
              m.y = prevY;
              m.landed = true;
              m.restAge = 0;
            }
          }
        } else {
          m.restAge += dt;
          if (m.restAge >= 2.2) {
            m.active = false;
            continue;
          }
          fadeMul = 1 - m.restAge / 2.2;
        }
        drawX = (m.x - state.cameraX) * state.zoom + this.width * 0.5;
        drawY = (m.y - state.cameraY) * state.zoom + this.height * 0.5;
        sizeScale = state.zoom;
      } else {
        m.x += m.vx * dt - camDx + Math.cos(state.timeSec * m.freq + m.phase) * m.amp * dt;
        m.y += m.vy * dt - camDy;
        m.rot += m.rotSpeed * dt;
        drawX = m.x;
        drawY = m.y;
      }

      if (drawX < -32 || drawX > this.width + 32 || drawY < -40 || drawY > this.height + 32) {
        m.active = false;
        continue;
      }

      const palette =
        m.kind === 0
          ? MEADOW_MOTE_COLORS
          : m.kind === 1
            ? FOREST_MOTE_COLORS
            : m.kind === 2
              ? DESERT_MOTE_COLORS
              : m.kind === 3
                ? ALPINE_MOTE_COLORS
                : m.kind === 4
                  ? AURORA_MOTE_COLORS
                  : m.kind === 6
                    ? CHERRY_MOTE_COLORS
                    : m.kind === 7
                      ? AUTUMN_MOTE_COLORS
                      : BARREN_MOTE_COLORS;

      ctx.globalAlpha = m.alpha * fadeMul * Math.max(0.15, altFactor);
      ctx.fillStyle = palette[m.colorIdx & 3];

      const sz = m.size * sizeScale;
      if (m.kind === 0 || m.kind === 1 || m.kind === 6 || m.kind === 7) {
        // Fluttering leaf / pine needle / cherry petal
        ctx.save();
        ctx.translate(drawX, drawY);
        ctx.rotate(m.landed ? m.rot : m.rot + Math.sin(state.timeSec * m.freq + m.phase) * 0.55);
        const w = m.kind === 1 ? sz * 1.6 : sz * 1.3;
        const h = m.kind === 1 ? sz * 0.45 : sz * 0.78;
        ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
        ctx.restore();
      } else {
        ctx.fillRect(Math.round(drawX), Math.round(drawY), sz, sz);
      }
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

    const lines = 22 + Math.round((player.cloudDensity ?? 0) * 26);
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

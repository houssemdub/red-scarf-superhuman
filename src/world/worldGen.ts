import { CHUNK_CELLS, CHUNK_SIZE, hashVariant, packCell } from '../sim/cell.ts';
import { Mat, MAT_DEFAULT_TEMP } from '../sim/materials.ts';
import {
  type BiomeId,
  Y_CAVES_START,
  Y_DEEP_CORE,
  Y_EXOSPHERE,
  Y_LAVA_FLOOR,
  Y_LAVA_SEA,
  Y_SEA_LEVEL,
  Y_SPACE,
  Y_TROPOSPHERE,
  Y_VOID_START,
  Y_WORLD_BOTTOM,
} from '../types.ts';
import { hash2D, hashFloat, hashFloat2D, hashInt, Noise2D } from './noise.ts';

interface SeedContext {
  seed: number;
  spawnCampY: number;
  continental: Noise2D;
  temperature: Noise2D;
  moisture: Noise2D;
  terrainA: Noise2D;
  terrainB: Noise2D;
  cloud: Noise2D;
  caveA: Noise2D;
  caveB: Noise2D;
  caveBiome: Noise2D;
  ore: Noise2D;
  oil: Noise2D;
  core: Noise2D;
  space: Noise2D;
}

const CONTEXT_CACHE = new Map<number, SeedContext>();
const MAX_CACHED_SEEDS = 8;

function getSeedContext(seed: number): SeedContext {
  const s = seed | 0;
  let ctx = CONTEXT_CACHE.get(s);
  if (ctx) return ctx;

  ctx = {
    seed: s,
    spawnCampY: 12,
    continental: new Noise2D(hashInt(s, 0x101)),
    temperature: new Noise2D(hashInt(s, 0x202)),
    moisture: new Noise2D(hashInt(s, 0x303)),
    terrainA: new Noise2D(hashInt(s, 0x404)),
    terrainB: new Noise2D(hashInt(s, 0x505)),
    cloud: new Noise2D(hashInt(s, 0x606)),
    caveA: new Noise2D(hashInt(s, 0x707)),
    caveB: new Noise2D(hashInt(s, 0x808)),
    caveBiome: new Noise2D(hashInt(s, 0x909)),
    ore: new Noise2D(hashInt(s, 0xa0a)),
    oil: new Noise2D(hashInt(s, 0xb0b)),
    core: new Noise2D(hashInt(s, 0xc0c)),
    space: new Noise2D(hashInt(s, 0xd0d)),
  };

  const w0 = computeSurfaceWeights(ctx, 0);
  const raw0 = computeRawSurfaceY(ctx, 0, w0);
  ctx.spawnCampY = Math.max(-6, Math.min(22, Math.round(raw0)));

  if (CONTEXT_CACHE.size >= MAX_CACHED_SEEDS) {
    const oldest = CONTEXT_CACHE.keys().next().value;
    if (oldest !== undefined) CONTEXT_CACHE.delete(oldest);
  }
  CONTEXT_CACHE.set(s, ctx);
  return ctx;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

type SurfaceBiome = 'meadow' | 'forest' | 'canyon_desert' | 'alpine_glacier' | 'ocean';

interface SurfaceWeights {
  meadow: number;
  forest: number;
  canyon: number;
  alpine: number;
  ocean: number;
  dominant: SurfaceBiome;
}

function computeSurfaceWeights(ctx: SeedContext, wx: number): SurfaceWeights {
  const sx = wx * 0.00055;
  // Spawn meadow bias around wx = 0 so initial landing & campsite are always pleasant sunlit meadow
  const spawnFactor = Math.exp(-(wx * wx) / (260 * 260));

  const continental = ctx.continental.fbm(sx, 1.3, 3) + 0.55 * spawnFactor;
  const temp = ctx.temperature.fbm(sx + 17.4, -4.1, 3) * (1 - 0.8 * spawnFactor);
  const moist = ctx.moisture.fbm(sx - 23.8, 9.2, 3) * (1 - 0.8 * spawnFactor);

  // Crisp coastal drop-off ocean blend from continentalness
  const ocean = 1 - smoothstep(-0.3, -0.08, continental);
  const land = 1 - ocean;

  // Land biome weights driven by macro temperature & moisture
  const alpineRaw = smoothstep(-0.08, -0.34, temp);
  const canyonRaw = smoothstep(0.08, 0.34, temp) * smoothstep(0.18, -0.14, moist);
  const forestRaw = smoothstep(0.05, 0.32, moist) * smoothstep(-0.32, -0.05, temp);
  const meadowRaw = Math.max(0.08, 1 - Math.min(1, alpineRaw * 0.95 + canyonRaw * 0.95 + forestRaw * 0.85));

  const landSum = alpineRaw + canyonRaw + forestRaw + meadowRaw;
  const inv = landSum > 0 ? land / landSum : 0;

  const meadow = meadowRaw * inv;
  const forest = forestRaw * inv;
  const canyon = canyonRaw * inv;
  const alpine = alpineRaw * inv;

  let dominant: SurfaceBiome = 'meadow';
  let best = meadow;
  if (forest > best) {
    best = forest;
    dominant = 'forest';
  }
  if (canyon > best) {
    best = canyon;
    dominant = 'canyon_desert';
  }
  if (alpine > best) {
    best = alpine;
    dominant = 'alpine_glacier';
  }
  if (ocean > best) {
    dominant = 'ocean';
  }

  return { meadow, forest, canyon, alpine, ocean, dominant };
}

function computeRawSurfaceY(ctx: SeedContext, wx: number, w: SurfaceWeights): number {
  const nBroad = ctx.terrainA.fbm(wx * 0.0028, 0.5, 4);
  const nDetail = ctx.terrainB.fbm(wx * 0.011, -1.7, 3);

  // Rolling emerald meadow valleys with occasional natural shallow pond depressions (never near spawn clearing)
  const pondClearMask = smoothstep(46, 78, Math.abs(wx));
  const pondNoise = ctx.moisture.noise2D(wx * 0.0065 + 41.2, 3.7);
  const pondDip = smoothstep(0.38, 0.72, pondNoise) * pondClearMask;
  const hMeadow = 12 + nBroad * 26 + nDetail * 5 + pondDip * 34;

  // Scenic rolling ancient forest hillsides
  const hForest = 2 + nBroad * 42 + nDetail * 9;

  // Bold stepped sandstone mesas & dramatic canyon cliffs (terraceStep = 22)
  const rawCanyon = -18 + nBroad * 78 + nDetail * 5;
  const terraceStep = 22;
  const tScaled = rawCanyon / terraceStep;
  const tFloor = Math.floor(tScaled);
  const tFrac = tScaled - tFloor;
  const duneRipple = Math.sin(wx * 0.042 + nBroad * 2.4) * 1.4;
  const hCanyon = (tFloor + smoothstep(0.28, 0.76, tFrac)) * terraceStep + duneRipple;

  // Dramatic high snow-capped alpine peaks rising deep into negative Y
  const alpineRidge = ctx.terrainA.ridged(wx * 0.0024, 7.3, 4);
  const alpineSub = ctx.terrainB.ridged(wx * 0.0065, -4.2, 2);
  const hAlpine = -58 - alpineRidge * 165 - alpineSub * 24 + nDetail * 10;

  // Crisp deep ocean seabed well below Y_SEA_LEVEL (40)
  const hOcean = 156 + nBroad * 48 + nDetail * 8;

  return (
    w.meadow * hMeadow +
    w.forest * hForest +
    w.canyon * hCanyon +
    w.alpine * hAlpine +
    w.ocean * hOcean
  );
}

function computeSurfaceYFromContext(ctx: SeedContext, wx: number, w: SurfaceWeights): number {
  const raw = computeRawSurfaceY(ctx, wx, w);

  // Smoothly flatten the Spawn Homestead Glade (wx = -52..+88), completely flat across wx = -26..+72
  if (wx >= -52 && wx <= 88) {
    if (wx >= -26 && wx <= 72) {
      return ctx.spawnCampY;
    }
    const flatT = wx < -26 ? smoothstep(-52, -26, wx) : 1 - smoothstep(72, 88, wx);
    return Math.round(raw + (ctx.spawnCampY - raw) * flatT);
  }

  return Math.round(raw);
}

export function getSpawnCampY(seed: number): number {
  return getSeedContext(seed).spawnCampY;
}

export function getSurfaceY(seed: number, wx: number): number {
  const ctx = getSeedContext(seed);
  const w = computeSurfaceWeights(ctx, wx);
  return computeSurfaceYFromContext(ctx, wx, w);
}

function getCaveSubBiome(ctx: SeedContext, wx: number, wy: number): 'caverns' | 'moss_grotto' | 'crystal_cathedral' {
  const n = ctx.caveBiome.fbm(wx * 0.0022, wy * 0.0022, 2);
  if (n > 0.22) return 'crystal_cathedral';
  if (n < -0.22) return 'moss_grotto';
  return 'caverns';
}

const BIOME_PREVIEW_COLORS: Readonly<Record<BiomeId, string>> = {
  void: '#05040c',
  outer_space: '#0c1020',
  exosphere: '#182b4d',
  troposphere: '#3d6da3',
  meadow: '#366832',
  forest: '#1f4a28',
  canyon_desert: '#a87442',
  alpine_glacier: '#c9dce8',
  ocean: '#1c4f8a',
  caverns: '#282b36',
  moss_grotto: '#1f6e52',
  crystal_cathedral: '#4d9eb5',
  deep_core: '#b83218',
  lava_sea: '#ff4a10',
};

export function getChunkPreviewColor(seed: number, cx: number, cy: number): string {
  const midX = cx * CHUNK_SIZE + (CHUNK_SIZE >> 1);
  const midY = cy * CHUNK_SIZE + (CHUNK_SIZE >> 1);
  if (midY < Y_VOID_START) return BIOME_PREVIEW_COLORS.void;
  if (midY < Y_SPACE) return BIOME_PREVIEW_COLORS.outer_space;
  if (midY < Y_EXOSPHERE) return BIOME_PREVIEW_COLORS.exosphere;
  if (midY < Y_TROPOSPHERE) return BIOME_PREVIEW_COLORS.troposphere;
  const ctx = getSeedContext(seed);
  if (midY >= Y_LAVA_SEA) return BIOME_PREVIEW_COLORS.lava_sea;
  if (midY >= Y_DEEP_CORE) return BIOME_PREVIEW_COLORS.deep_core;
  if (midY >= Y_CAVES_START) return BIOME_PREVIEW_COLORS[getCaveSubBiome(ctx, midX, midY)];
  const w = computeSurfaceWeights(ctx, midX);
  const sy = computeSurfaceYFromContext(ctx, midX, w);
  const skyLine = w.dominant === 'ocean' ? Math.min(sy, Y_SEA_LEVEL) : sy;
  if (midY + (CHUNK_SIZE >> 1) < skyLine) return BIOME_PREVIEW_COLORS.troposphere;
  return BIOME_PREVIEW_COLORS[w.dominant];
}

export function getBiomeAt(seed: number, wx: number, wy: number): BiomeId {
  if (wy < Y_VOID_START) return 'void';
  if (wy < Y_SPACE) return 'outer_space';
  if (wy < Y_EXOSPHERE) return 'exosphere';
  if (wy < Y_TROPOSPHERE) return 'troposphere';
  const ctx = getSeedContext(seed);
  if (wy >= Y_LAVA_SEA) return 'lava_sea';
  if (wy >= Y_DEEP_CORE) return 'deep_core';
  if (wy >= Y_CAVES_START) return getCaveSubBiome(ctx, wx, wy);
  return computeSurfaceWeights(ctx, wx).dominant;
}

function makeCell(mat: Mat, wx: number, wy: number, tempOverride?: number): number {
  const temp = tempOverride !== undefined ? tempOverride : MAT_DEFAULT_TEMP[mat];
  return packCell(mat, temp, hashVariant(wx, wy));
}

function ambientAirTemp(wy: number): number {
  if (wy <= Y_SPACE) return -160;
  if (wy < Y_EXOSPHERE) {
    const t = (wy - Y_SPACE) / (Y_EXOSPHERE - Y_SPACE);
    return -160 + t * 145;
  }
  if (wy < Y_TROPOSPHERE) {
    const t = (wy - Y_EXOSPHERE) / (Y_TROPOSPHERE - Y_EXOSPHERE);
    return -15 + t * 30;
  }
  if (wy >= Y_DEEP_CORE) {
    return Math.min(320, 90 + (wy - Y_DEEP_CORE) * 0.18);
  }
  return 20;
}

// Reusable module-level caches for 10x faster subterranean chunk generation.
// CAVE_CACHE covers local lx = -2..129, ly = -2..129 (stride 132) via 2x2 coarse grid upsampling.
const CAVE_PAD = 2;
const CAVE_STRIDE = CHUNK_SIZE + CAVE_PAD * 2; // 132
const CAVE_CACHE = new Float32Array(CAVE_STRIDE * CAVE_STRIDE);
const CAVE_COARSE_SIZE = (CAVE_STRIDE >> 1) + 1; // 67 (covers -2..130 in steps of 2)
const CAVE_COARSE = new Float32Array(CAVE_COARSE_SIZE * CAVE_COARSE_SIZE);

// Coarse cave sub-biome cache (17x17, step 8, covers local 0..128 seamlessly across chunks)
const BIOME_COARSE_STEP = 8;
const BIOME_COARSE_SIZE = CHUNK_SIZE / BIOME_COARSE_STEP + 1; // 17
const BIOME_COARSE = new Float32Array(BIOME_COARSE_SIZE * BIOME_COARSE_SIZE);

function caveCarveValue(ctx: SeedContext, wx: number, wy: number): number {
  // Subtle domain warp so tunnels bend, pinch, and widen like natural karst/lava tubes
  const warpX = ctx.caveA.noise2D(wx * 0.0045 + 13.1, wy * 0.0045 - 7.4) * 28;
  const warpY = ctx.caveB.noise2D(wx * 0.0045 - 21.7, wy * 0.0045 + 15.9) * 22;
  const x = wx + warpX;
  const y = wy + warpY;

  // Interconnected ridged worm tunnels blended with grand macro cavern chambers
  const w1 = ctx.caveA.ridged(x * 0.0115, y * 0.0135, 2);
  const w2 = ctx.caveB.ridged(x * 0.0085 + 31.7, y * 0.0105 - 19.3, 2);
  const worms = (w1 > w2 ? w1 : w2) + w1 * w2 * 0.14;

  // Macro vaulted chamber field (stretched slightly horizontally for exploreable caverns)
  const chamberRaw = ctx.caveB.noise2D(x * 0.0044 - 17.5, y * 0.0072 + 11.2);
  if (chamberRaw <= 0.36) return worms;
  const chamber = smoothstep(0.36, 0.82, chamberRaw) * 0.94;
  return (worms > chamber ? worms : chamber) + worms * chamber * 0.08;
}

function fillCaveCache(ctx: SeedContext, seed: number, x0: number, y0: number): void {
  const jitterSeed = seed ^ 0xca7e123;
  // 1. Evaluate cave carve noise ONCE on 2x2 coarse grid
  for (let gy = 0; gy < CAVE_COARSE_SIZE; gy++) {
    const wy = y0 - CAVE_PAD + (gy << 1);
    const coarseRow = gy * CAVE_COARSE_SIZE;
    for (let gx = 0; gx < CAVE_COARSE_SIZE; gx++) {
      const wx = x0 - CAVE_PAD + (gx << 1);
      CAVE_COARSE[coarseRow + gx] = caveCarveValue(ctx, wx, wy);
    }
  }

  // 2. Bilinearly upsample into CAVE_CACHE (132x132) with O(1) deterministic edge jitter
  const cellsPerAxis = CAVE_STRIDE >> 1; // 66
  for (let gy = 0; gy < cellsPerAxis; gy++) {
    const cRow0 = gy * CAVE_COARSE_SIZE;
    const cRow1 = cRow0 + CAVE_COARSE_SIZE;
    const dstRow0 = (gy << 1) * CAVE_STRIDE;
    const dstRow1 = dstRow0 + CAVE_STRIDE;
    const wy0 = y0 - CAVE_PAD + (gy << 1);
    const wy1 = wy0 + 1;

    for (let gx = 0; gx < cellsPerAxis; gx++) {
      const v00 = CAVE_COARSE[cRow0 + gx];
      const v10 = CAVE_COARSE[cRow0 + gx + 1];
      const v01 = CAVE_COARSE[cRow1 + gx];
      const v11 = CAVE_COARSE[cRow1 + gx + 1];

      const dx0 = gx << 1;
      const wx0 = x0 - CAVE_PAD + dx0;
      const wx1 = wx0 + 1;

      const j00 = ((hash2D(wx0, wy0, jitterSeed) & 255) * (1 / 255) - 0.5) * 0.016;
      const j10 = ((hash2D(wx1, wy0, jitterSeed) & 255) * (1 / 255) - 0.5) * 0.016;
      const j01 = ((hash2D(wx0, wy1, jitterSeed) & 255) * (1 / 255) - 0.5) * 0.016;
      const j11 = ((hash2D(wx1, wy1, jitterSeed) & 255) * (1 / 255) - 0.5) * 0.016;

      CAVE_CACHE[dstRow0 + dx0] = v00 + j00;
      CAVE_CACHE[dstRow0 + dx0 + 1] = 0.5 * (v00 + v10) + j10;
      CAVE_CACHE[dstRow1 + dx0] = 0.5 * (v00 + v01) + j01;
      CAVE_CACHE[dstRow1 + dx0 + 1] = 0.25 * (v00 + v10 + v01 + v11) + j11;
    }
  }
}

function fillCaveBiomeCache(ctx: SeedContext, x0: number, y0: number): void {
  for (let gy = 0; gy < BIOME_COARSE_SIZE; gy++) {
    const wy = y0 + gy * BIOME_COARSE_STEP;
    const row = gy * BIOME_COARSE_SIZE;
    for (let gx = 0; gx < BIOME_COARSE_SIZE; gx++) {
      const wx = x0 + gx * BIOME_COARSE_STEP;
      BIOME_COARSE[row + gx] = ctx.caveBiome.fbm(wx * 0.0022, wy * 0.0022, 2);
    }
  }
}

function sampleCaveBiomeCached(lx: number, ly: number): 'caverns' | 'moss_grotto' | 'crystal_cathedral' {
  const gx = lx >> 3;
  const gy = ly >> 3;
  const fx = (lx & 7) * 0.125;
  const fy = (ly & 7) * 0.125;
  const row0 = gy * BIOME_COARSE_SIZE + gx;
  const row1 = row0 + BIOME_COARSE_SIZE;
  const top = BIOME_COARSE[row0] + (BIOME_COARSE[row0 + 1] - BIOME_COARSE[row0]) * fx;
  const bot = BIOME_COARSE[row1] + (BIOME_COARSE[row1 + 1] - BIOME_COARSE[row1]) * fx;
  const n = top + (bot - top) * fy;
  if (n > 0.22) return 'crystal_cathedral';
  if (n < -0.22) return 'moss_grotto';
  return 'caverns';
}

function caveThresholdAt(wy: number, surfY: number): number {
  const depthBelowSurf = wy - surfY;
  if (depthBelowSurf < 56) return 10; // Keep shallow ground & mountains solid (no sky-blue pinholes)
  if (wy < Y_CAVES_START) {
    // Taper cave entrances smoothly into the subterranean zone (sparse, deliberate tunnels)
    const t = smoothstep(56, Math.max(120, Y_CAVES_START - surfY), depthBelowSurf);
    return 1.05 - t * 0.08;
  }
  if (wy >= Y_DEEP_CORE) return 0.96;
  return 0.92;
}

function isCaveAirFromCache(lx: number, ly: number, wy: number, surfY: number): boolean {
  if (wy < surfY + 36 || wy >= Y_DEEP_CORE) return false;
  const cx = lx + CAVE_PAD;
  let val: number;
  if (ly >= -CAVE_PAD && ly < CHUNK_SIZE + CAVE_PAD) {
    val = CAVE_CACHE[(ly + CAVE_PAD) * CAVE_STRIDE + cx];
  } else if (ly < -CAVE_PAD) {
    const edge = CAVE_CACHE[cx];
    const inner = CAVE_CACHE[2 * CAVE_STRIDE + cx];
    val = edge + (edge - inner) * 0.5 * (-CAVE_PAD - ly);
  } else {
    const edge = CAVE_CACHE[(CAVE_STRIDE - 1) * CAVE_STRIDE + cx];
    const inner = CAVE_CACHE[(CAVE_STRIDE - 3) * CAVE_STRIDE + cx];
    val = edge + (edge - inner) * 0.5 * (ly - (CHUNK_SIZE + CAVE_PAD - 1));
  }
  return val > caveThresholdAt(wy, surfY);
}

/** Exact mathematical early-out for 2-octave FBM > threshold (gain = 0.5, lacunarity = 2.0). */
function fbm2Exceeds(noise: Noise2D, x: number, y: number, thresh: number): boolean {
  const n0 = noise.noise2D(x, y);
  // (n0 + 0.5 * n1) / 1.5 > thresh  =>  since n1 <= 1, n0 must exceed thresh * 1.5 - 0.5
  if (n0 <= thresh * 1.5 - 0.5) return false;
  if (n0 > thresh * 1.5 + 0.5) return true;
  const n1 = noise.noise2D(x * 2, y * 2);
  return (n0 + 0.5 * n1) * (2 / 3) > thresh;
}

/** Exact mathematical early-out for 2-octave ridged > threshold (gain = 0.5, lacunarity = 2.0). */
function ridged2Exceeds(noise: Noise2D, x: number, y: number, thresh: number): boolean {
  const a0 = 1.0 - Math.abs(noise.noise2D(x, y));
  const r0 = a0 * a0;
  // (r0 + 0.5 * r1) / 1.5 > thresh  =>  since r1 <= 1, r0 must exceed thresh * 1.5 - 0.5
  if (r0 <= thresh * 1.5 - 0.5) return false;
  if (r0 > thresh * 1.5) return true;
  const a1 = 1.0 - Math.abs(noise.noise2D(x * 2, y * 2));
  return (r0 + 0.5 * a1 * a1) * (2 / 3) > thresh;
}

interface SpaceBody {
  cx: number;
  cy: number;
  radius: number;
  kind: 'asteroid' | 'comet' | 'moonlet';
  seedVal: number;
}

function collectSpaceBodies(seed: number, x0: number, y0: number, x1: number, y1: number): SpaceBody[] {
  const bodies: SpaceBody[] = [];

  // Asteroids & Comets on 104x104 macro grid (sparse belt bodies)
  const aCell = 104;
  const agx0 = Math.floor((x0 - 34) / aCell);
  const agx1 = Math.floor((x1 + 34) / aCell);
  const agy0 = Math.floor((y0 - 34) / aCell);
  const agy1 = Math.floor((Math.min(y1, Y_SPACE) + 34) / aCell);

  for (let gy = agy0; gy <= agy1; gy++) {
    for (let gx = agx0; gx <= agx1; gx++) {
      const h = hash2D(gx, gy, seed ^ 0x51ace1);
      const roll = (h & 0xffff) / 65536;
      if (roll > 0.40) continue;
      const cx = gx * aCell + 20 + ((h >>> 16) % (aCell - 40));
      const cy = gy * aCell + 20 + ((hash2D(gx, gy, seed ^ 0x51ace2) >>> 16) % (aCell - 40));
      if (cy > Y_SPACE - 18) continue;
      const radius = 9 + ((h >>> 8) % 14);
      if (cy - radius < Y_VOID_START) continue;
      const isComet = ((h >>> 24) & 3) === 0;
      bodies.push({ cx, cy, radius, kind: isComet ? 'comet' : 'asteroid', seedVal: h });
    }
  }

  // Rogue Moonlets on 320x320 macro grid (rare landmarks)
  const mCell = 320;
  const mgx0 = Math.floor((x0 - 68) / mCell);
  const mgx1 = Math.floor((x1 + 68) / mCell);
  const mgy0 = Math.floor((y0 - 68) / mCell);
  const mgy1 = Math.floor((Math.min(y1, Y_SPACE - 80) + 68) / mCell);

  for (let gy = mgy0; gy <= mgy1; gy++) {
    for (let gx = mgx0; gx <= mgx1; gx++) {
      const h = hash2D(gx, gy, seed ^ 0x90091e);
      if (((h & 0xffff) / 65536) > 0.26) continue;
      const cx = gx * mCell + 72 + ((h >>> 16) % (mCell - 144));
      const cy = gy * mCell + 72 + ((hash2D(gx, gy, seed ^ 0x90092f) >>> 16) % (mCell - 144));
      if (cy > Y_SPACE - 60) continue;
      const radius = 28 + ((h >>> 8) % 24);
      if (cy - radius < Y_VOID_START) continue;
      bodies.push({ cx, cy, radius, kind: 'moonlet', seedVal: h });
    }
  }

  return bodies;
}

interface CoreGeode {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  seedVal: number;
}

function collectCoreGeodes(seed: number, x0: number, y0: number, x1: number, y1: number): CoreGeode[] {
  const geodes: CoreGeode[] = [];
  const gCell = 148;
  const gx0 = Math.floor((x0 - 44) / gCell);
  const gx1 = Math.floor((x1 + 44) / gCell);
  const gy0 = Math.floor((Math.max(y0, Y_DEEP_CORE) - 44) / gCell);
  const gy1 = Math.floor((y1 + 44) / gCell);

  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const h = hash2D(gx, gy, seed ^ 0x6e0de5);
      if (((h & 0xffff) / 65536) > 0.34) continue;
      const cx = gx * gCell + 36 + ((h >>> 16) % (gCell - 72));
      const cy = gy * gCell + 36 + ((hash2D(gx, gy, seed ^ 0x6e0de6) >>> 16) % (gCell - 72));
      if (cy < Y_DEEP_CORE + 40) continue;
      if (cy > Y_LAVA_SEA - 90) continue;
      const rx = 18 + ((h >>> 8) % 16);
      const ry = 14 + ((h >>> 12) % 12);
      geodes.push({ cx, cy, rx, ry, seedVal: h });
    }
  }

  return geodes;
}

function stampCell(
  cells: Uint32Array,
  x0: number,
  y0: number,
  wx: number,
  wy: number,
  mat: Mat,
  tempOverride?: number,
  onlyOverAir = false
): void {
  const lx = wx - x0;
  const ly = wy - y0;
  if (lx < 0 || lx >= CHUNK_SIZE || ly < 0 || ly >= CHUNK_SIZE) return;
  const idx = (ly << 7) | lx;
  if (onlyOverAir && (cells[idx] & 0xff) !== Mat.AIR) return;
  cells[idx] = makeCell(mat, wx, wy, tempOverride);
}

function stampTreeRoots(
  cells: Uint32Array,
  x0: number,
  y0: number,
  tx: number,
  surfY: number,
  trunkW: number,
  woodMat: Mat,
  treeHash: number
): void {
  const rootCount = 3;
  for (let r = 0; r < rootCount; r++) {
    const dir = r === 0 ? -1 : r === 1 ? 1 : ((treeHash & 1) === 0 ? -1 : 1);
    const depth = 6 + ((hashInt(r, treeHash ^ 0x9007) & 7));
    let rx = tx + Math.floor(trunkW * 0.5) + dir * (r === 2 ? 0 : 1);
    for (let dy = 0; dy < depth; dy++) {
      const wy = surfY + dy;
      stampCell(cells, x0, y0, rx, wy, woodMat);
      if (dy < 4) stampCell(cells, x0, y0, rx + dir, wy, woodMat);
      if ((hash2D(rx, wy, treeHash ^ 0x411) & 3) === 0) {
        rx += dir;
      }
    }
  }
}

function stampOakTree(
  cells: Uint32Array,
  x0: number,
  y0: number,
  tx: number,
  surfY: number,
  height: number,
  canopyR: number,
  trunkW: number,
  woodMat: Mat,
  withVines: boolean,
  treeHash: number
): void {
  const trunkLeft = tx - (trunkW >> 1);
  const leanDir = (treeHash & 1) === 0 ? 1 : -1;
  const leanAmt = ((treeHash >>> 4) % 3); // 0..2px organic sway

  // Flared root base & gently swaying sturdy trunk
  for (let dy = -2; dy < height; dy++) {
    const wy = surfY - 1 - dy;
    let flare = 0;
    if (dy <= 0) flare = 2;
    else if (dy <= 3) flare = 1;
    const sway = dy > 6 ? Math.round(((dy - 6) / Math.max(1, height - 6)) * leanAmt * leanDir) : 0;
    for (let dx = -flare; dx < trunkW + flare; dx++) {
      stampCell(cells, x0, y0, trunkLeft + dx + sway, wy, woodMat);
    }
  }
  stampTreeRoots(cells, x0, y0, tx, surfY, trunkW, woodMat, treeHash);

  // Upper structural boughs branching into the canopy
  const topX = tx + (leanAmt * leanDir);
  const topY = surfY - height;
  const branchSpan = Math.round(canopyR * 0.52);
  for (let b = 0; b <= branchSpan; b++) {
    const by = topY + Math.round(canopyR * 0.35) - Math.round(b * 0.55);
    stampCell(cells, x0, y0, topX - b, by, woodMat);
    stampCell(cells, x0, y0, topX - b, by + 1, woodMat);
    stampCell(cells, x0, y0, topX + b, by, woodMat);
    stampCell(cells, x0, y0, topX + b, by + 1, woodMat);
  }

  // Lush multi-lobed leaf canopy
  const lobes: Array<[number, number, number]> = [
    [0, -2, canopyR],
    [-Math.round(canopyR * 0.62), 2, Math.round(canopyR * 0.72)],
    [Math.round(canopyR * 0.62), 2, Math.round(canopyR * 0.72)],
    [0, -Math.round(canopyR * 0.52), Math.round(canopyR * 0.72)],
    [-Math.round(canopyR * 0.36), -Math.round(canopyR * 0.32), Math.round(canopyR * 0.62)],
    [Math.round(canopyR * 0.36), -Math.round(canopyR * 0.32), Math.round(canopyR * 0.62)],
  ];

  for (const [ox, oy, r] of lobes) {
    const r2 = r * r;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dy * dy * 1.22;
        if (d2 > r2) continue;
        // Soft natural dithered silhouette at outer rim
        if (d2 > r2 * 0.78 && (hash2D(tx + ox + dx, topY + oy + dy, treeHash) & 3) === 0) continue;
        stampCell(cells, x0, y0, tx + ox + dx, topY + oy + dy, Mat.LEAVES, undefined, true);
      }
    }
  }

  // Hanging forest vines descending from lower canopy edges
  if (withVines) {
    const span = Math.round(canopyR * 1.15);
    for (let dx = -span; dx <= span; dx += 3) {
      const vh = hashInt(tx + dx, treeHash ^ 0x71ae);
      if ((vh & 7) > 2) continue;
      const vineLen = 6 + ((vh >>> 3) % 13);
      const startY = topY + Math.round(canopyR * 0.52);
      for (let k = 0; k < vineLen; k++) {
        const wy = startY + k;
        if (wy >= surfY - 2) break;
        stampCell(cells, x0, y0, tx + dx, wy, Mat.VINE, undefined, true);
      }
    }
  }
}

function stampBirchTree(
  cells: Uint32Array,
  x0: number,
  y0: number,
  tx: number,
  surfY: number,
  height: number,
  treeHash: number
): void {
  const lean = (treeHash & 1) === 0 ? 1 : -1;
  for (let dy = -2; dy < height; dy++) {
    const wy = surfY - 1 - dy;
    const sway = dy > 8 ? Math.round(((dy - 8) / Math.max(1, height - 8)) * 2 * lean) : 0;
    const mat = (dy & 3) === 1 ? Mat.QUARTZ : Mat.SOFTWOOD;
    stampCell(cells, x0, y0, tx + sway, wy, mat);
    stampCell(cells, x0, y0, tx + 1 + sway, wy, (dy & 3) === 2 ? Mat.QUARTZ : Mat.SOFTWOOD);
  }
  stampTreeRoots(cells, x0, y0, tx, surfY, 2, Mat.SOFTWOOD, treeHash);

  const topX = tx + 2 * lean;
  const topY = surfY - height;
  const clusters: Array<[number, number, number]> = [
    [0, -2, 7],
    [-5, 2, 6],
    [5, 1, 6],
    [0, 4, 6],
  ];
  for (const [ox, oy, r] of clusters) {
    const r2 = r * r;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dy * dy * 1.18;
        if (d2 > r2) continue;
        if (d2 > r2 * 0.72 && (hash2D(topX + ox + dx, topY + oy + dy, treeHash) & 3) === 0) continue;
        const leafMat = (hash2D(topX + ox + dx, topY + oy + dy, treeHash ^ 0x511) & 15) === 0 ? Mat.WILDFLOWER : Mat.LEAVES;
        stampCell(cells, x0, y0, topX + ox + dx, topY + oy + dy, leafMat, undefined, true);
      }
    }
  }
}

function stampWeepingWillow(
  cells: Uint32Array,
  x0: number,
  y0: number,
  tx: number,
  surfY: number,
  height: number,
  treeHash: number
): void {
  const lean = (treeHash & 1) === 0 ? 1 : -1;
  for (let dy = -2; dy < height; dy++) {
    const wy = surfY - 1 - dy;
    const sway = Math.round(Math.sin((dy / Math.max(1, height)) * Math.PI * 0.7) * 3 * lean);
    const w = dy <= 3 ? 4 : 3;
    for (let dx = -1; dx < w - 1; dx++) {
      stampCell(cells, x0, y0, tx + dx + sway, wy, Mat.SOFTWOOD);
    }
  }
  stampTreeRoots(cells, x0, y0, tx, surfY, 3, Mat.SOFTWOOD, treeHash);

  const topX = tx + 2 * lean;
  const topY = surfY - height;
  const canopyR = 13;
  for (let dy = -8; dy <= 5; dy++) {
    for (let dx = -canopyR; dx <= canopyR; dx++) {
      const d2 = (dx * dx) / (canopyR * canopyR) + (dy * dy) / 64;
      if (d2 > 1) continue;
      if (d2 > 0.78 && (hash2D(topX + dx, topY + dy, treeHash) & 3) === 0) continue;
      stampCell(cells, x0, y0, topX + dx, topY + dy, Mat.LEAVES, undefined, true);
    }
  }
  // Long drooping willow curtains
  for (let dx = -canopyR + 1; dx <= canopyR - 1; dx += 2) {
    const vh = hashInt(topX + dx, treeHash ^ 0x811);
    const len = 7 + (vh % 10);
    for (let k = 1; k <= len; k++) {
      stampCell(cells, x0, y0, topX + dx, topY + 4 + k, (k & 1) === 0 ? Mat.VINE : Mat.LEAVES, undefined, true);
    }
  }
}

function stampConiferTree(
  cells: Uint32Array,
  x0: number,
  y0: number,
  tx: number,
  surfY: number,
  height: number,
  trunkW: number,
  treeHash: number
): void {
  // Massive tapered redwood trunk with buttress roots
  for (let dy = -2; dy < height; dy++) {
    const wy = surfY - 1 - dy;
    let curW = trunkW;
    if (dy > height * 0.78) curW = Math.max(2, trunkW - 2);
    else if (dy > height * 0.55) curW = Math.max(2, trunkW - 1);
    const left = tx - (curW >> 1);
    const flare = dy <= 1 ? 2 : dy <= 5 ? 1 : 0;
    for (let dx = -flare; dx < curW + flare; dx++) {
      stampCell(cells, x0, y0, left + dx, wy, Mat.SOFTWOOD);
    }
  }

  // 6-8 sweeping evergreen bough tiers
  const tiers = height >= 76 ? 8 : height >= 64 ? 7 : 6;
  const crownStart = Math.round(height * 0.22);
  const crownSpan = height - crownStart + 6;
  const tierStep = crownSpan / tiers;

  for (let tier = 0; tier < tiers; tier++) {
    const tierBase = crownStart + Math.round(tier * tierStep);
    const tierH = Math.max(7, Math.round(tierStep * 1.55));
    const tNorm = tier / (tiers - 1);
    const maxW = Math.max(4, Math.round((1.15 - tNorm * 0.82) * (height * 0.22)));

    for (let row = 0; row < tierH; row++) {
      const frac = 1 - row / tierH;
      const halfW = Math.max(1, Math.round(maxW * frac));
      const wy = surfY - tierBase - row;
      for (let dx = -halfW; dx <= halfW; dx++) {
        // Subtle sweeping bough droop at outer tips
        const droop = Math.abs(dx) > halfW * 0.65 && row < 3 ? 1 : 0;
        if (Math.abs(dx) === halfW && (hash2D(tx + dx, wy, treeHash) & 3) === 0) continue;
        stampCell(cells, x0, y0, tx + dx, wy + droop, Mat.LEAVES, undefined, true);
      }
    }
  }

  // Pointed spire tip
  const spireBase = surfY - height - 3;
  for (let k = 0; k < 5; k++) {
    const hw = k < 2 ? 1 : 0;
    for (let dx = -hw; dx <= hw; dx++) {
      stampCell(cells, x0, y0, tx + dx, spireBase - k, Mat.LEAVES, undefined, true);
    }
  }

  // Hanging vines from lowest bough on tall redwoods
  if ((treeHash & 3) === 0) {
    const baseY = surfY - crownStart + 2;
    for (const side of [-8, -4, 4, 8]) {
      const len = 6 + ((hashInt(tx + side, treeHash) >>> 2) % 10);
      for (let k = 0; k < len; k++) {
        if (baseY + k >= surfY - 2) break;
        stampCell(cells, x0, y0, tx + side, baseY + k, Mat.VINE, undefined, true);
      }
    }
  }
}

function stampOasisPalm(
  cells: Uint32Array,
  x0: number,
  y0: number,
  tx: number,
  surfY: number,
  height: number,
  lean: number
): void {
  let topX = tx;
  const topY = surfY - height;
  // Curved 2px trunk with small root base
  for (let dy = -1; dy < height; dy++) {
    const t = Math.max(0, dy / height);
    const bend = Math.round(lean * t * t * 7);
    topX = tx + bend;
    stampCell(cells, x0, y0, topX, surfY - 1 - dy, Mat.SOFTWOOD);
    stampCell(cells, x0, y0, topX + 1, surfY - 1 - dy, Mat.SOFTWOOD);
    if (dy <= 1) {
      stampCell(cells, x0, y0, topX - 1, surfY - 1 - dy, Mat.SOFTWOOD);
    }
  }
  // Sweeping pixel fronds (dx = -10..10)
  for (let dx = -10; dx <= 10; dx++) {
    const adx = Math.abs(dx);
    const mainDroop = Math.floor((dx * dx) / 14);
    stampCell(cells, x0, y0, topX + dx, topY + mainDroop, Mat.LEAVES, undefined, true);
    if (adx <= 9) {
      stampCell(cells, x0, y0, topX + dx, topY + 1 + Math.floor((dx * dx) / 16), Mat.LEAVES, undefined, true);
    }
    if (adx <= 8) {
      const upperArch = Math.floor((dx * dx) / 18) - 2;
      stampCell(cells, x0, y0, topX + dx, topY + upperArch, Mat.LEAVES, undefined, true);
    }
    if (adx <= 5) {
      stampCell(cells, x0, y0, topX + dx, topY - 3 + Math.floor((dx * dx) / 12), Mat.LEAVES, undefined, true);
    }
  }
}

function stampThermalVent(
  cells: Uint32Array,
  x0: number,
  y0: number,
  vx: number,
  surfY: number,
  height: number
): void {
  for (let dy = -3; dy < height; dy++) {
    const wy = surfY - dy;
    const t = Math.max(0, dy / height);
    const halfW = Math.max(2, Math.round(5.5 - t * 3.5));
    for (let dx = -halfW; dx <= halfW; dx++) {
      if (Math.abs(dx) <= 1 && dy < height - 1) {
        stampCell(cells, x0, y0, vx + dx, wy, Mat.MAGMA, 1350);
      } else {
        stampCell(cells, x0, y0, vx + dx, wy, Mat.BASALT, 180);
      }
    }
  }
}

function stampMeadowBoulder(
  cells: Uint32Array,
  x0: number,
  y0: number,
  bx: number,
  surfY: number,
  rx: number,
  ry: number,
  bHash: number
): void {
  for (let dy = -ry; dy <= 2; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      const nx = dx / rx;
      const ny = dy / ry;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1.05) continue;
      if (d2 > 0.8 && (hash2D(bx + dx, surfY + dy, bHash) & 3) === 0) continue;
      const mat = dy === -ry && (hash2D(bx + dx, surfY + dy, bHash ^ 0x405) & 3) === 0 ? Mat.GRASS : Mat.GRANITE;
      stampCell(cells, x0, y0, bx + dx, surfY + dy, mat);
    }
  }
}

function stampFallenLog(
  cells: Uint32Array,
  x0: number,
  y0: number,
  lxStart: number,
  surfY: number,
  length: number,
  logHash: number
): void {
  const woodMat = (logHash & 1) === 0 ? Mat.HARDWOOD : Mat.SOFTWOOD;
  for (let i = 0; i < length; i++) {
    const wx = lxStart + i;
    stampCell(cells, x0, y0, wx, surfY - 1, woodMat);
    stampCell(cells, x0, y0, wx, surfY - 2, woodMat);
    if (i > 1 && i < length - 2 && (hashInt(wx, logHash ^ 0x9055) & 3) === 0) {
      const topMat = (hashInt(wx, logHash ^ 0x123) & 7) === 0 ? Mat.GLOWING_MOSS : Mat.LEAVES;
      stampCell(cells, x0, y0, wx, surfY - 3, topMat, undefined, true);
    }
  }
}

function stampSubmergedPillar(
  cells: Uint32Array,
  x0: number,
  y0: number,
  px: number,
  surfY: number,
  height: number,
  halfW: number,
  pHash: number
): void {
  for (let dy = -3; dy < height; dy++) {
    const wy = surfY - dy;
    // Stepped ancient pedestal base and weathered upper shaft
    const w = dy <= 2 ? halfW + 1 : halfW;
    for (let dx = -w; dx <= w; dx++) {
      // Weathered jagged broken top crown
      if (dy >= height - 4) {
        const edgeChip = (hash2D(px + dx, wy, pHash) & 3) === 0;
        if (edgeChip && Math.abs(dx) >= w - 1) continue;
      }
      // Subtle erosion pits along column face
      if (dy > 3 && Math.abs(dx) === w && (hash2D(px + dx, wy, pHash ^ 0x77) & 7) === 0) continue;
      const mat = ((dy >> 2) & 1) === 0 ? Mat.SANDSTONE : Mat.GRANITE;
      stampCell(cells, x0, y0, px + dx, wy, mat, 16);
    }
  }
  // Clinging kelp tuft on pillar flank
  const kelpSide = (pHash & 1) === 0 ? -(halfW + 1) : halfW + 1;
  const kelpLen = 5 + ((pHash >>> 5) % 8);
  for (let k = 1; k <= kelpLen; k++) {
    stampCell(cells, x0, y0, px + kelpSide, surfY - k, Mat.KELP, 16, true);
  }
}

// Crisp 2px-thick A-frame tent roof height profile indexed by |wx - 17| (0..7)
const TENT_ROOF_DY = [11, 10, 9, 8, 7, 5, 4, 2] as const;

function stampSpawnCampsite(
  cells: Uint32Array,
  x0: number,
  y0: number,
  campY: number
): void {
  // 1. Guarantee crystal-clear open Mat.AIR headroom directly above the campfire (wx = -6..+6, wy = campY-28..campY-5)
  //    plus clear the campfire footprint down to campY - 1 so no stray flora intrudes.
  for (let wy = campY - 28; wy <= campY - 1; wy++) {
    for (let wx = -6; wx <= 6; wx++) {
      stampCell(cells, x0, y0, wx, wy, Mat.AIR, 20);
    }
  }

  // Solid heat-safe ground & hearth ring stones (wx = -4..+4)
  for (let wx = -4; wx <= 4; wx++) {
    stampCell(cells, x0, y0, wx, campY + 1, Mat.TOPSOIL, 24);
  }
  for (let wx = -2; wx <= 2; wx++) {
    stampCell(cells, x0, y0, wx, campY, Mat.BASALT, 85);
  }

  // Hearth ring stones (GRANITE / BASALT) at wx = -4, -3, +3, +4 (wy = campY - 1 and campY)
  stampCell(cells, x0, y0, -4, campY - 1, Mat.GRANITE, 45);
  stampCell(cells, x0, y0, -4, campY, Mat.BASALT, 45);
  stampCell(cells, x0, y0, -3, campY - 1, Mat.BASALT, 70);
  stampCell(cells, x0, y0, -3, campY, Mat.GRANITE, 60);
  stampCell(cells, x0, y0, 3, campY - 1, Mat.BASALT, 70);
  stampCell(cells, x0, y0, 3, campY, Mat.GRANITE, 60);
  stampCell(cells, x0, y0, 4, campY - 1, Mat.GRANITE, 45);
  stampCell(cells, x0, y0, 4, campY, Mat.BASALT, 45);

  // Crossed base logs (Mat.HARDWOOD) at wx = -2..+2, wy = campY - 1
  for (let wx = -2; wx <= 2; wx++) {
    stampCell(cells, x0, y0, wx, campY - 1, Mat.HARDWOOD, 140);
  }

  // Initial cozy flames (Mat.FIRE, 650°C) at wx = -1..+1, wy = campY - 3..-4
  for (let wx = -1; wx <= 1; wx++) {
    stampCell(cells, x0, y0, wx, campY - 3, Mat.FIRE, 650);
    stampCell(cells, x0, y0, wx, campY - 4, Mat.FIRE, 650);
  }

  // Glowing warm campfire embers (Mat.EMBER, 420°C) at wx = -2..+2, wy = campY - 2 and center wx = 0, wy = campY - 3
  for (let wx = -2; wx <= 2; wx++) {
    stampCell(cells, x0, y0, wx, campY - 2, Mat.EMBER, 420);
  }
  stampCell(cells, x0, y0, 0, campY - 3, Mat.EMBER, 420);

  // Cozy wooden bench beside the campfire (wx = -15..-7) facing the fire
  for (let wy = campY - 7; wy <= campY - 1; wy++) {
    for (let wx = -22; wx <= -6; wx++) {
      stampCell(cells, x0, y0, wx, wy, Mat.AIR, 20);
    }
  }
  for (let wx = -15; wx <= -7; wx++) {
    stampCell(cells, x0, y0, wx, campY, Mat.GRASS, 20);
    stampCell(cells, x0, y0, wx, campY - 2, Mat.SOFTWOOD, 22);
    stampCell(cells, x0, y0, wx, campY - 3, Mat.HARDWOOD, 22);
  }
  stampCell(cells, x0, y0, -14, campY - 1, Mat.HARDWOOD, 22);
  stampCell(cells, x0, y0, -8, campY - 1, Mat.HARDWOOD, 22);
  for (let wy = campY - 6; wy <= campY - 4; wy++) {
    stampCell(cells, x0, y0, -15, wy, Mat.SOFTWOOD, 22);
    stampCell(cells, x0, y0, -14, wy, Mat.HARDWOOD, 22);
  }
  stampCell(cells, x0, y0, -7, campY - 4, Mat.SOFTWOOD, 22); // Front armrest

  // Stacked firewood pile beside the bench (wx = -19..-16)
  for (let wx = -19; wx <= -16; wx++) {
    stampCell(cells, x0, y0, wx, campY - 1, (wx & 1) === 0 ? Mat.HARDWOOD : Mat.SOFTWOOD, 20);
  }
  for (let wx = -18; wx <= -17; wx++) {
    stampCell(cells, x0, y0, wx, campY - 2, Mat.HARDWOOD, 20);
  }

  // Warm golden lantern post at the left edge of the clearing (wx = -21)
  for (let wy = campY - 10; wy <= campY - 1; wy++) {
    stampCell(cells, x0, y0, -21, wy, Mat.HARDWOOD, 20);
  }
  stampCell(cells, x0, y0, -20, campY - 10, Mat.HARDWOOD, 20);
  stampCell(cells, x0, y0, -19, campY - 10, Mat.HARDWOOD, 20);
  stampCell(cells, x0, y0, -19, campY - 9, Mat.GOLD, 25);
  stampCell(cells, x0, y0, -19, campY - 8, Mat.GOLD, 25);

  // 2. Grand Player-Scaled Two-Story Log Cabin & Covered Porch (wx = +6..+69, at campY)
  // Clear cabin envelope first
  for (let wy = campY - 48; wy <= campY - 1; wy++) {
    for (let wx = 5; wx <= 70; wx++) {
      stampCell(cells, x0, y0, wx, wy, Mat.AIR, 20);
    }
  }

  // Stone foundation & porch deck (wx = +6..+69)
  for (let wx = 6; wx <= 69; wx++) {
    stampCell(cells, x0, y0, wx, campY + 1, Mat.GRANITE, 20);
    stampCell(cells, x0, y0, wx, campY, wx === 6 || wx === 16 || wx === 67 || wx === 69 ? Mat.BASALT : Mat.GRANITE, 20);
    if (wx >= 7 && wx <= 67) {
      stampCell(cells, x0, y0, wx, campY - 1, Mat.HARDWOOD, 20);
    }
  }

  // Covered front porch (wx = 6..16): open air with sturdy porch post & warm golden lantern
  for (let wy = campY - 23; wy <= campY - 2; wy++) {
    stampCell(cells, x0, y0, 8, wy, Mat.HARDWOOD, 20);
    stampCell(cells, x0, y0, 9, wy, Mat.HARDWOOD, 20);
  }
  for (let wx = 6; wx <= 16; wx++) {
    stampCell(cells, x0, y0, wx, campY - 24, Mat.SOFTWOOD, 20);
    stampCell(cells, x0, y0, wx, campY - 25, Mat.HARDWOOD, 20);
  }
  stampCell(cells, x0, y0, 12, campY - 23, Mat.HARDWOOD, 20);
  stampCell(cells, x0, y0, 12, campY - 22, Mat.GOLD, 25);
  stampCell(cells, x0, y0, 12, campY - 21, Mat.GOLD, 25);

  // Solid warm log-cabin facade (wx = 16..67, wy = campY - 25 .. campY - 2)
  for (let wy = campY - 25; wy <= campY - 2; wy++) {
    const logMat = (wy & 1) === 0 ? Mat.HARDWOOD : Mat.SOFTWOOD;
    for (let wx = 16; wx <= 67; wx++) {
      const isCorner = wx === 16 || wx === 67;
      stampCell(cells, x0, y0, wx, wy, isCorner ? Mat.HARDWOOD : logMat, 20);
    }
  }

  // Tall player-scaled wooden front door with brass/gold handle (wx = 20..26, wy = campY - 17 .. campY - 2)
  for (let wy = campY - 17; wy <= campY - 2; wy++) {
    for (let wx = 20; wx <= 26; wx++) {
      const isFrame = wx === 20 || wx === 26 || wy === campY - 17;
      stampCell(cells, x0, y0, wx, wy, isFrame ? Mat.HARDWOOD : Mat.SOFTWOOD, 20);
    }
  }
  stampCell(cells, x0, y0, 25, campY - 9, Mat.GOLD, 20);

  // Two large warm glowing 4-pane ground-floor windows (wx = 31..39 and wx = 49..57, wy = campY - 18 .. campY - 10)
  for (const winX of [31, 49]) {
    for (let wy = campY - 18; wy <= campY - 10; wy++) {
      for (let wx = winX; wx <= winX + 8; wx++) {
        const isFrame = wx === winX || wx === winX + 8 || wy === campY - 18 || wy === campY - 10;
        const isMullion = wx === winX + 4 || wy === campY - 14;
        stampCell(cells, x0, y0, wx, wy, isFrame || isMullion ? Mat.HARDWOOD : Mat.GOLD, 25);
      }
    }
  }

  // Fill gable triangle under pitched roof with warm timber (peak at wx = 41, campY - 44)
  for (let dx = -25; dx <= 25; dx++) {
    const wx = 41 + dx;
    const adx = Math.abs(dx);
    const roofBottom = campY - 42 + Math.floor((adx * 18) / 27);
    for (let wy = roofBottom; wy <= campY - 26; wy++) {
      const logMat = (wy & 1) === 0 ? Mat.HARDWOOD : Mat.SOFTWOOD;
      stampCell(cells, x0, y0, wx, wy, logMat, 20);
    }
  }

  // Cozy attic gable window (wx = 37..45, wy = campY - 35 .. campY - 28)
  for (let wy = campY - 35; wy <= campY - 28; wy++) {
    for (let wx = 37; wx <= 45; wx++) {
      const isFrame = wx === 37 || wx === 45 || wy === campY - 35 || wy === campY - 28;
      const isMullion = wx === 41 || wy === campY - 31;
      stampCell(cells, x0, y0, wx, wy, isFrame || isMullion ? Mat.HARDWOOD : Mat.GOLD, 25);
    }
  }

  // Steep pitched wooden roof (wx = 14..68, peak at wx = 41, campY - 44)
  for (let dx = -27; dx <= 27; dx++) {
    const wx = 41 + dx;
    const adx = Math.abs(dx);
    const roofY = campY - 44 + Math.floor((adx * 18) / 27);
    stampCell(cells, x0, y0, wx, roofY, Mat.HARDWOOD, 20);
    stampCell(cells, x0, y0, wx, roofY + 1, Mat.SOFTWOOD, 20);
  }

  // Crimson gable trim under roof peak (Red Scarf homage)
  for (let wx = 39; wx <= 43; wx++) {
    stampCell(cells, x0, y0, wx, campY - 39, Mat.TENT_CLOTH, 20);
  }

  // Tall stone chimney stack rising cleanly through the right roof slope (wx = 57..60)
  for (let wy = campY - 46; wy <= campY - 26; wy++) {
    stampCell(cells, x0, y0, 57, wy, Mat.GRANITE, 26);
    stampCell(cells, x0, y0, 58, wy, Mat.BASALT, 26);
    stampCell(cells, x0, y0, 59, wy, Mat.BASALT, 26);
    stampCell(cells, x0, y0, 60, wy, Mat.GRANITE, 26);
  }

  // Wildflowers tucked beside the porch steps & rear foundation
  stampCell(cells, x0, y0, 5, campY - 1, Mat.WILDFLOWER, 20);
  stampCell(cells, x0, y0, 68, campY - 1, Mat.WILDFLOWER, 20);
  stampCell(cells, x0, y0, 70, campY - 1, Mat.WILDFLOWER, 20);
}

// Alpine glacier tarns: frozen, partially-melted lakes that only form inside real bowls.
// The water surface is the classic "trapping rain water" level — the lower of the highest
// terrain to the left/right within GLACIER_REACH — so it is flat across a basin, always
// contained by visible rims, and a pure function of world-space surface heights (seam-safe).
const GLACIER_REACH = 40;
const GLACIER_MIN_DEPTH = 4;
const GLACIER_MAX_DEPTH = 20;
const GLACIER_ICE_CAP = 5;

function computeGlacierBasinTops(
  ctx: SeedContext,
  x0: number,
  surfYs: Int32Array,
  surfBiomes: SurfaceBiome[]
): Int32Array | null {
  let anyAlpineBasinCandidate = false;
  for (let lx = 0; lx < CHUNK_SIZE; lx++) {
    if (surfBiomes[lx] === 'alpine_glacier' && surfYs[lx] <= -8 && surfYs[lx] >= -140) {
      anyAlpineBasinCandidate = true;
      break;
    }
  }
  if (!anyAlpineBasinCandidate) return null;

  const span = CHUNK_SIZE + GLACIER_REACH * 2;
  const heights = new Int32Array(span);
  const isAlpine = new Uint8Array(span);
  for (let i = 0; i < span; i++) {
    const lx = i - GLACIER_REACH;
    if (lx >= 0 && lx < CHUNK_SIZE) {
      heights[i] = surfYs[lx];
      isAlpine[i] = surfBiomes[lx] === 'alpine_glacier' ? 1 : 0;
    } else {
      const wx = x0 + lx;
      const w = computeSurfaceWeights(ctx, wx);
      heights[i] = computeSurfaceYFromContext(ctx, wx, w);
      isAlpine[i] = w.dominant === 'alpine_glacier' ? 1 : 0;
    }
  }

  // Sliding minimum over each reach (bounded by GLACIER_REACH) so basin detection stays cheap.
  // A smaller Y is higher terrain, so the minimum height is the enclosing rim elevation.
  const leftMin = new Int32Array(span);
  const rightMin = new Int32Array(span);
  for (let i = 0; i < span; i++) {
    let m = heights[i];
    const from = Math.max(0, i - GLACIER_REACH);
    for (let j = from; j < i; j++) {
      if (heights[j] < m) m = heights[j];
    }
    leftMin[i] = m;
  }
  for (let i = span - 1; i >= 0; i--) {
    let m = heights[i];
    const to = Math.min(span - 1, i + GLACIER_REACH);
    for (let j = to; j > i; j--) {
      if (heights[j] < m) m = heights[j];
    }
    rightMin[i] = m;
  }

  const tops = new Int32Array(CHUNK_SIZE);
  for (let lx = 0; lx < CHUNK_SIZE; lx++) {
    const i = lx + GLACIER_REACH;
    const sy = surfYs[lx];
    tops[lx] = sy; // top == sy means "no water": water fills wy in [top, sy)
    if (!isAlpine[i] || sy > -8 || sy < -140) continue;
    if (leftMin[i] >= sy || rightMin[i] >= sy) continue; // needs a higher rim on both sides
    let top = Math.max(leftMin[i], rightMin[i]);
    const depth = sy - top;
    if (depth < GLACIER_MIN_DEPTH) continue;
    if (depth > GLACIER_MAX_DEPTH) top = sy - GLACIER_MAX_DEPTH;
    tops[lx] = top;
  }
  return tops;
}

export function generateChunk(seed: number, cx: number, cy: number): Uint32Array {
  const ctx = getSeedContext(seed);
  const cells = new Uint32Array(CHUNK_CELLS);

  const x0 = cx * CHUNK_SIZE;
  const y0 = cy * CHUNK_SIZE;
  const x1 = x0 + CHUNK_SIZE - 1;
  const y1 = y0 + CHUNK_SIZE - 1;

  // Pre-fill ambient air for entire chunk
  for (let ly = 0; ly < CHUNK_SIZE; ly++) {
    const airCell = packCell(Mat.AIR, ambientAirTemp(y0 + ly), 0);
    const rowOff = ly << 7;
    cells.fill(airCell, rowOff, rowOff + CHUNK_SIZE);
  }

  // Pure void above the world ceiling: silent, empty, starless dark.
  if (y1 < Y_VOID_START) {
    return cells;
  }

  // Solid bedrock beneath the molten sea floor.
  if (y0 >= Y_WORLD_BOTTOM) {
    const rock = packCell(Mat.BEDROCK, 20, 0);
    cells.fill(rock);
    return cells;
  }

  // ---------------------------------------------------------------------------
  // 1. OUTER SPACE (wy < Y_SPACE) & EXOSPHERE TRANSITION
  // ---------------------------------------------------------------------------
  if (y0 < Y_SPACE + 64) {
    const bodies = collectSpaceBodies(seed, x0, y0, x1, y1);
    const spaceMaxLy = Math.min(CHUNK_SIZE, Y_SPACE + 64 - y0);

    for (let ly = 0; ly < spaceMaxLy; ly++) {
      const wy = y0 + ly;
      const rowOff = ly << 7;

      // Ambient space dust wisps in asteroid belts
      if (wy < Y_SPACE + 32 && wy >= Y_VOID_START) {
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const wx = x0 + lx;
          const beltBand = Math.sin(wy * 0.008 + ctx.space.noise2D(wx * 0.002, 0) * 2.0);
          if (beltBand > 0.45) {
            const dust = ctx.space.fbm(wx * 0.028, wy * 0.028, 2);
            if (dust > 0.74) {
              cells[rowOff | lx] = makeCell(Mat.SPACE_DUST, wx, wy);
            }
          }
        }
      }
    }

    // Stamp space bodies (asteroids, comets, rogue moonlets + dust halos)
    for (const b of bodies) {
      const haloR = b.kind === 'moonlet' ? b.radius + 11 : b.radius + 6;
      const bx0 = Math.max(x0, b.cx - haloR);
      const bx1 = Math.min(x1, b.cx + haloR);
      const by0 = Math.max(y0, b.cy - haloR);
      const by1 = Math.min(y1, b.cy + haloR);

      for (let wy = by0; wy <= by1; wy++) {
        const ly = wy - y0;
        const rowOff = ly << 7;
        const dy = wy - b.cy;
        for (let wx = bx0; wx <= bx1; wx++) {
          const lx = wx - x0;
          const dx = wx - b.cx;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const crag = ctx.space.noise2D(wx * 0.08 + (b.seedVal & 63), wy * 0.08) * (b.radius * 0.22);
          const effR = b.radius + crag;

          if (dist <= effR) {
            if (b.kind === 'comet') {
              const coreMat = dist < effR * 0.35 && (hash2D(wx, wy, b.seedVal) & 7) === 0
                ? Mat.ASTEROID
                : Mat.COMET_ICE;
              cells[rowOff | lx] = makeCell(coreMat, wx, wy);
            } else if (b.kind === 'moonlet') {
              // Carve small top-rim impact crater
              const craterDx = dx - b.radius * 0.25;
              const craterDy = dy + b.radius * 0.72;
              if (craterDx * craterDx + craterDy * craterDy < (b.radius * 0.32) ** 2) continue;

              let mat = Mat.ASTEROID;
              if (dist < effR * 0.52) mat = Mat.BASALT;
              else if (ctx.ore.noise2D(wx * 0.12, wy * 0.12) > 0.64) mat = Mat.IRON;
              cells[rowOff | lx] = makeCell(mat, wx, wy, -135);
            } else {
              let mat = Mat.ASTEROID;
              const vein = ctx.ore.noise2D(wx * 0.15, wy * 0.15);
              if (vein > 0.68) mat = Mat.IRON;
              else if (vein < -0.74) mat = Mat.GOLD;
              cells[rowOff | lx] = makeCell(mat, wx, wy);
            }
          } else if (dist <= effR + (b.kind === 'moonlet' ? 9 : 5)) {
            // Luminous Space Dust halo & comet tail
            const isHalo = (hash2D(wx, wy, b.seedVal) & 7) === 0;
            const isCometTail = b.kind === 'comet' && dx > 0 && Math.abs(dy) < b.radius * 0.65 && (hash2D(wx, wy, b.seedVal) & 3) === 0;
            if ((isHalo || isCometTail) && (cells[rowOff | lx] & 0xff) === Mat.AIR) {
              cells[rowOff | lx] = makeCell(Mat.SPACE_DUST, wx, wy);
            }
          }
        }
      }
    }

    // Early stratum fast-path: pure space chunks skip troposphere & surface weights completely
    if (y1 < Y_SPACE) {
      return cells;
    }
  }

  // ---------------------------------------------------------------------------
  // 2. TROPOSPHERE CLOUD BANKS (Y_EXOSPHERE .. -220)
  // ---------------------------------------------------------------------------
  if (y1 >= Y_EXOSPHERE && y0 <= -220) {
    const lyStart = Math.max(0, Y_EXOSPHERE - y0);
    const lyEnd = Math.min(CHUNK_SIZE - 1, -220 - y0);

    for (let ly = lyStart; ly <= lyEnd; ly++) {
      const wy = y0 + ly;
      // Altitude envelope peaking around wy = -560 inside Y_EXOSPHERE..-350
      const env =
        smoothstep(Y_EXOSPHERE, -700, wy) * (1 - smoothstep(-400, -220, wy));
      if (env <= 0.05) continue;

      const rowOff = ly << 7;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = x0 + lx;
        const n = ctx.cloud.fbm(wx * 0.009, wy * 0.032, 3);
        // Flat-bottomed puff layering
        const puff = n * 0.5 + 0.5;
        if (puff * env > 0.72) {
          cells[rowOff | lx] = makeCell(Mat.CLOUD, wx, wy);
        }
      }
    }
  }

  // Early exit if completely above all terrain & towering surface features
  if (y1 < -310) {
    return cells;
  }

  // Precompute column surface heights & biomes for this chunk
  const surfYs = new Int32Array(CHUNK_SIZE);
  const surfBiomes: SurfaceBiome[] = new Array(CHUNK_SIZE);
  let minSurfY = 1e9;
  let maxSurfY = -1e9;

  for (let lx = 0; lx < CHUNK_SIZE; lx++) {
    const wx = x0 + lx;
    const w = computeSurfaceWeights(ctx, wx);
    const sy = computeSurfaceYFromContext(ctx, wx, w);
    surfYs[lx] = sy;
    surfBiomes[lx] = w.dominant;
    if (sy < minSurfY) minSurfY = sy;
    if (sy > maxSurfY) maxSurfY = sy;
  }

  // Precompute alpine glacier tarn water surfaces (per column; equals surfY where there is no tarn).
  const glacierTops =
    y1 >= -150 && y0 <= -8 ? computeGlacierBasinTops(ctx, x0, surfYs, surfBiomes) : null;

  // Precompute the undulating shoreline of the bottom molten sea once per column.
  const lavaTops = y1 >= Y_LAVA_SEA ? new Int32Array(CHUNK_SIZE) : null;
  if (lavaTops) {
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      const wx = x0 + lx;
      lavaTops[lx] = Y_LAVA_SEA + Math.round(ctx.core.noise2D(wx * 0.0065, 4.7) * 28);
    }
  }

  // Early stratum fast-path: pure open-sky chunks return pre-filled ambient air immediately (< 0.1ms)
  if (y0 >= Y_TROPOSPHERE && y1 < minSurfY - 116 && y1 < Y_SEA_LEVEL - 4) {
    return cells;
  }

  // Shallow surface-only fast-path: skip caves, oil, natural gas, and ore noise completely
  const hasSubterranean = y1 >= minSurfY + 34 && y0 < Y_DEEP_CORE;
  if (hasSubterranean) {
    fillCaveCache(ctx, seed, x0, y0);
    if (y1 >= Y_CAVES_START) {
      fillCaveBiomeCache(ctx, x0, y0);
    }
  }

  // Precompute per-column geological strata warp & subterranean aquifer levels ONCE per chunk
  const strataWarp = new Int32Array(CHUNK_SIZE);
  const aquiferLevel = new Int32Array(CHUNK_SIZE);
  const aquiferZone = new Float32Array(CHUNK_SIZE);
  if (hasSubterranean || y1 >= minSurfY) {
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      const wx = x0 + lx;
      strataWarp[lx] = Math.round(
        ctx.terrainA.noise2D(wx * 0.008, 12.3) * 26 + ctx.terrainB.noise2D(wx * 0.024, -8.1) * 7
      );
      if (hasSubterranean) {
        aquiferLevel[lx] = 112 + Math.round(ctx.oil.noise2D(wx * 0.008, 2.5) * 14);
        aquiferZone[lx] = ctx.moisture.noise2D(wx * 0.004, 8.1);
      }
    }
  }

  // Pre-collect core geodes if chunk overlaps deep core
  const geodes = y1 >= Y_DEEP_CORE - 32 ? collectCoreGeodes(seed, x0, y0, x1, y1) : [];

  // ---------------------------------------------------------------------------
  // 3, 4, 5. SURFACE, SUBTERRANEAN CAVES, AND MANTLE / DEEP CORE
  // ---------------------------------------------------------------------------
  for (let ly = 0; ly < CHUNK_SIZE; ly++) {
    const wy = y0 + ly;
    const rowOff = ly << 7;
    const caveRowOff = (ly + CAVE_PAD) * CAVE_STRIDE + CAVE_PAD;

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      const wx = x0 + lx;
      const sy = surfYs[lx];
      const biome = surfBiomes[lx];

      // --- Above solid terrain ---
      if (wy < sy) {
        // Ocean water column up to Y_SEA_LEVEL
        if (biome === 'ocean' && wy >= Y_SEA_LEVEL) {
          cells[rowOff | lx] = makeCell(Mat.WATER, wx, wy, 16);
          continue;
        }
        // Meadow natural ponds & streams (strictly outside spawn clearing)
        if (biome === 'meadow' && Math.abs(wx) > 40 && sy > Y_SEA_LEVEL - 6 && wy >= Y_SEA_LEVEL - 6) {
          cells[rowOff | lx] = makeCell(Mat.WATER, wx, wy, 18);
          continue;
        }
        // Canyon desert oasis pools
        if (biome === 'canyon_desert' && sy > Y_SEA_LEVEL - 4 && wy >= Y_SEA_LEVEL - 4) {
          cells[rowOff | lx] = makeCell(Mat.WATER, wx, wy, 22);
          continue;
        }
        // Alpine glacier frozen tarns inside bowls (flat water surface, ice cap on top)
        if (biome === 'alpine_glacier' && glacierTops !== null && wy >= glacierTops[lx]) {
          const isIceCap = wy < glacierTops[lx] + GLACIER_ICE_CAP;
          cells[rowOff | lx] = makeCell(isIceCap ? Mat.ICE : Mat.WATER, wx, wy, isIceCap ? -14 : 4);
          continue;
        }
        continue;
      }

      // --- 5a. BOTTOM MOLTEN SEA (wy >= undulating lava shoreline) ---
      if (lavaTops !== null && wy >= lavaTops[lx]) {
        if (wy >= Y_LAVA_FLOOR) {
          cells[rowOff | lx] = makeCell(Mat.BEDROCK, wx, wy);
        } else {
          // Thin obsidian crust flecks riding the molten surface.
          const crust = wy === lavaTops[lx] && (hash2D(wx, wy, seed ^ 0x1a7a) & 3) === 0;
          cells[rowOff | lx] = crust
            ? makeCell(Mat.OBSIDIAN, wx, wy, 1350)
            : makeCell(Mat.MAGMA, wx, wy, 1350);
        }
        continue;
      }

      // --- 5. MANTLE & DEEP CORE (wy >= Y_DEEP_CORE = 1600) ---
      if (wy >= Y_DEEP_CORE) {
        const coreDepth = wy - Y_DEEP_CORE;

        // Glowing magma rivers & vertical geothermal vents (1350°C)
        const isRiver = ridged2Exceeds(ctx.core, wx * 0.008, wy * 0.011, 0.76);
        const isVent = !isRiver && ridged2Exceeds(ctx.core, wx * 0.014, wy * 0.003, 0.87);
        if (isRiver || isVent) {
          // Vaulted superheated air headspace above magma rivers
          const upperCheck =
            isRiver &&
            (hash2D(wx, wy, seed) & 3) !== 0 &&
            !ridged2Exceeds(ctx.core, wx * 0.008, (wy - 4) * 0.011, 0.76);
          if (upperCheck && !isVent) {
            cells[rowOff | lx] = makeCell(Mat.AIR, wx, wy, 420);
          } else {
            cells[rowOff | lx] = makeCell(Mat.MAGMA, wx, wy, 1350);
          }
          continue;
        }

        const rockSwirl = ctx.core.fbm(wx * 0.018, wy * 0.018, 3);
        const bedrockProb = smoothstep(180, 680, coreDepth);
        let mat: Mat;
        if (bedrockProb > 0.2 && rockSwirl + bedrockProb * 0.75 > 0.85) {
          mat = Mat.BEDROCK;
        } else if (rockSwirl < -0.18) {
          mat = Mat.OBSIDIAN;
        } else {
          mat = Mat.BASALT;
        }

        // Deep ore flecks
        if (mat !== Mat.BEDROCK && ctx.ore.noise2D(wx * 0.06, wy * 0.06) > 0.75) {
          mat = Mat.GOLD;
        }

        const rockTemp = Math.min(480, 120 + coreDepth * 0.25);
        cells[rowOff | lx] = makeCell(mat, wx, wy, rockTemp);
        continue;
      }

      // --- 4. SUBTERRANEAN CAVES (tapering below surface, full from Y_CAVES_START = 280) ---
      const depth = wy - sy;
      let caveVal = 0;
      let caveThresh = 10;

      if (hasSubterranean && depth >= 36) {
        caveThresh = caveThresholdAt(wy, sy);
        caveVal = CAVE_CACHE[caveRowOff + lx];

        if (caveVal > caveThresh) {
          const subBiome = wy >= Y_CAVES_START ? sampleCaveBiomeCached(lx, ly) : 'caverns';

          // Stalactites & stalagmites (reading directly from CAVE_CACHE, zero noise loops)
          if (caveVal < caveThresh + 0.11) {
            const stalHash = hashInt(wx, seed ^ 0x57a1ac);
            const stalLen = (stalHash & 7) < 2 ? 3 + ((stalHash >>> 3) % 8) : 0;
            if (stalLen > 0) {
              let hitCeiling = false;
              for (let k = 1; k <= stalLen; k++) {
                if (!isCaveAirFromCache(lx, ly - k, wy - k, sy)) {
                  hitCeiling = true;
                  break;
                }
              }
              if (hitCeiling) {
                const stalMat = wy < 560 && (stalHash & 8) !== 0 ? Mat.SANDSTONE : Mat.GRANITE;
                cells[rowOff | lx] = makeCell(stalMat, wx, wy);
                continue;
              }

              const migHash = hashInt(wx, seed ^ 0x57a1a9);
              const migLen = (migHash & 7) < 2 ? 3 + ((migHash >>> 3) % 7) : 0;
              if (migLen > 0) {
                let hitFloor = false;
                for (let k = 1; k <= migLen; k++) {
                  if (!isCaveAirFromCache(lx, ly + k, wy + k, sy)) {
                    hitFloor = true;
                    break;
                  }
                }
                if (hitFloor) {
                  const migMat = wy < 560 && (migHash & 8) !== 0 ? Mat.SANDSTONE : Mat.GRANITE;
                  cells[rowOff | lx] = makeCell(migMat, wx, wy);
                  continue;
                }
              }
            }
          }

          // Moss Grotto: glowing moss ceilings/walls, hanging vines, & underground aquifers
          if (subBiome === 'moss_grotto') {
            if (caveVal < caveThresh + 0.065) {
              const adjCeiling = !isCaveAirFromCache(lx, ly - 1, wy - 1, sy);
              const adjWall =
                !adjCeiling &&
                (!isCaveAirFromCache(lx - 1, ly, wy, sy) || !isCaveAirFromCache(lx + 1, ly, wy, sy));
              if (adjCeiling || (adjWall && (hash2D(wx, wy, seed) & 3) < 2)) {
                cells[rowOff | lx] = makeCell(Mat.GLOWING_MOSS, wx, wy);
                continue;
              }
              // Glowing moss drape (2nd cell from ceiling)
              if (!isCaveAirFromCache(lx, ly - 2, wy - 2, sy) && (hashInt(wx, seed ^ 0x4055) & 3) === 0) {
                cells[rowOff | lx] = makeCell(Mat.GLOWING_MOSS, wx, wy);
                continue;
              }
            } else if (caveVal < caveThresh + 0.095) {
              // Hanging subterranean vines from grotto ceilings
              const vh = hashInt(wx, seed ^ 0x91ae);
              if ((vh & 7) === 0) {
                const vLen = 3 + ((vh >>> 3) % 6);
                let ceilingAbove = false;
                for (let k = 1; k <= vLen; k++) {
                  if (!isCaveAirFromCache(lx, ly - k, wy - k, sy)) {
                    ceilingAbove = true;
                    break;
                  }
                }
                if (ceilingAbove) {
                  cells[rowOff | lx] = makeCell(Mat.VINE, wx, wy);
                  continue;
                }
              }
            }
            // Underground water pools in lower basins of grotto chambers
            if (((wy % 148) + 148) % 148 > aquiferLevel[lx]) {
              // Roughly one pool in sixteen is saline, so brine is findable in the wild.
              const saline = (hashInt(wx, seed ^ 0x5a17) & 15) === 0;
              cells[rowOff | lx] = makeCell(saline ? Mat.BRINE : Mat.WATER, wx, wy, 15);
              continue;
            }
          } else if (subBiome === 'crystal_cathedral') {
            // Bold quartz crystal clusters protruding from cave walls/floors/ceilings
            if (caveVal < caveThresh + 0.068) {
              if (ridged2Exceeds(ctx.ore, wx * 0.068, wy * 0.068, 0.65)) {
                // One canopy in sixteen is living light crystal instead of quartz.
                const lumen = (hashInt(wx, seed ^ 0x1c0f) & 15) === 0;
                cells[rowOff | lx] = makeCell(lumen ? Mat.LUMEN_CRYSTAL : Mat.QUARTZ, wx, wy);
                continue;
              }
            }
          } else if (wy >= Y_CAVES_START + 40 && wy < 1160 && aquiferZone[lx] > 0.16) {
            // Underground aquifers nestled in lower cavern floors
            if (((wy % 164) + 164) % 164 > aquiferLevel[lx] + 24) {
              cells[rowOff | lx] = makeCell(Mat.WATER, wx, wy, 14);
              continue;
            }
          }

          // Otherwise open cave air
          continue;
        }
      }

      // --- 3. SOLID SURFACE & SUBTERRANEAN ROCK ---
      if (!hasSubterranean || (wy < Y_CAVES_START && depth < 42)) {
        let mat: Mat = Mat.GRANITE;
        let tempOverride: number | undefined;

        if (biome === 'meadow') {
          if (Math.abs(wx) > 40 && sy > Y_SEA_LEVEL - 6) {
            mat = depth < 3 ? Mat.WET_SAND : depth < 6 ? Mat.SAND : depth < 11 ? Mat.MUD : Mat.GRANITE;
          } else if (Math.abs(wx) > 40 && sy >= Y_SEA_LEVEL - 8 && sy <= Y_SEA_LEVEL - 6) {
            mat = depth < 2 ? Mat.SAND : depth < 5 ? Mat.WET_SAND : depth < 12 ? Mat.TOPSOIL : Mat.GRANITE;
          } else if (depth < 2) {
            mat = Mat.GRASS;
          } else {
            // Smooth wavy layer boundaries: blend only right where each layer meets the next
            const nBound = ctx.terrainB.noise2D(wx * 0.038, wy * 0.055);
            const dither = (hash2D(wx, wy, seed ^ 0x57a7a) & 255) * (1 / 255);
            const soilEnd = 12 + nBound * 4;
            const sandEnd = 52 + strataWarp[lx] * 0.5 + nBound * 8;

            if (depth < soilEnd - 2) {
              mat = Mat.TOPSOIL;
            } else if (depth < soilEnd + 2) {
              const t = smoothstep(soilEnd - 2, soilEnd + 2, depth);
              mat = dither < t ? Mat.SANDSTONE : Mat.TOPSOIL;
            } else if (depth < sandEnd - 4) {
              mat = Mat.SANDSTONE;
            } else if (depth < sandEnd + 4) {
              const t = smoothstep(sandEnd - 4, sandEnd + 4, depth);
              mat = dither < t ? Mat.GRANITE : Mat.SANDSTONE;
            } else {
              mat = Mat.GRANITE;
            }
          }
        } else if (biome === 'forest') {
          if (depth < 2) {
            mat = Mat.GRASS;
          } else {
            const nBound = ctx.terrainB.noise2D(wx * 0.038, wy * 0.055);
            const dither = (hash2D(wx, wy, seed ^ 0x57a7a) & 255) * (1 / 255);
            const soilEnd = 13 + nBound * 4;
            const sandEnd = 40 + strataWarp[lx] * 0.4 + nBound * 7;

            if (depth < soilEnd - 2) {
              mat = Mat.TOPSOIL;
            } else if (depth < soilEnd + 2) {
              const t = smoothstep(soilEnd - 2, soilEnd + 2, depth);
              mat = dither < t ? Mat.SANDSTONE : Mat.TOPSOIL;
            } else if (depth < sandEnd - 4) {
              mat = Mat.SANDSTONE;
            } else if (depth < sandEnd + 4) {
              const t = smoothstep(sandEnd - 4, sandEnd + 4, depth);
              mat = dither < t ? Mat.GRANITE : Mat.SANDSTONE;
            } else {
              mat = Mat.GRANITE;
            }
          }
        } else if (biome === 'canyon_desert') {
          if (sy > Y_SEA_LEVEL - 4) {
            mat = depth < 5 ? Mat.WET_SAND : Mat.SANDSTONE;
          } else if (depth < 5) {
            // Flat mesa tops & valleys carry golden sand dunes; steep cliff faces expose stratified sandstone
            const neighborSlope = Math.abs(surfYs[Math.min(CHUNK_SIZE - 1, lx + 1)] - sy);
            mat = neighborSlope <= 1 ? Mat.SAND : Mat.SANDSTONE;
          } else if (depth < 36) {
            const bandY = wy + strataWarp[lx];
            mat = ((bandY >> 3) & 7) === 3 ? Mat.GRANITE : Mat.SANDSTONE;
          }
        } else if (biome === 'alpine_glacier') {
          if (sy < -10 && depth < 8) {
            mat = Mat.SNOW;
            tempOverride = -8;
          } else if (sy < -10 && depth < 13 && (hash2D(wx, wy, seed) & 3) === 0) {
            mat = Mat.ICE;
            tempOverride = -14;
          } else {
            mat = Mat.GRANITE;
            if (sy < -10) tempOverride = -6;
          }
        } else if (biome === 'ocean') {
          if (depth < 6) {
            mat = Mat.WET_SAND;
            tempOverride = 16;
          } else if (depth < 14) {
            mat = Mat.SAND;
            tempOverride = 16;
          } else if (depth < 24) {
            mat = Mat.SANDSTONE;
          }
        }

        cells[rowOff | lx] = makeCell(mat, wx, wy, tempOverride);
        continue;
      }

      // --- Solid subterranean host rock: Clean beds that blend smoothly right at layer boundaries ---
      const nBound = ctx.terrainB.noise2D(wx * 0.025, wy * 0.035);
      const dither = (hash2D(wx, wy, seed ^ 0x57a7a) & 255) * (1 / 255);
      const warpedY = wy + strataWarp[lx] * 0.6 + nBound * 12;
      const upperSandEnd = 90;
      const midGraniteEnd = 520;
      let mat: Mat = Mat.GRANITE;
      if (warpedY < upperSandEnd - 8) {
        mat = Mat.SANDSTONE;
      } else if (warpedY < upperSandEnd + 8) {
        const t = smoothstep(upperSandEnd - 8, upperSandEnd + 8, warpedY);
        mat = dither < t ? Mat.GRANITE : Mat.SANDSTONE;
      } else if (warpedY < midGraniteEnd - 24) {
        mat = Mat.GRANITE;
      } else if (warpedY < midGraniteEnd + 24) {
        const t = smoothstep(midGraniteEnd - 24, midGraniteEnd + 24, warpedY);
        mat = dither < t ? Mat.BASALT : Mat.GRANITE;
      } else {
        mat = Mat.BASALT;
      }

      // Geothermal feeder chimneys rising slightly above Y_DEEP_CORE
      if (wy > 1440 && ridged2Exceeds(ctx.core, wx * 0.014, wy * 0.003, 0.89)) {
        cells[rowOff | lx] = makeCell(Mat.MAGMA, wx, wy, 1350);
        continue;
      }

      // Oil & Natural Gas pockets in subterranean strata (340..1460)
      if (wy >= 340 && wy <= 1460) {
        if (fbm2Exceeds(ctx.oil, wx * 0.019, wy * 0.022, 0.62)) {
          cells[rowOff | lx] = makeCell(Mat.OIL, wx, wy);
          continue;
        }
        if (fbm2Exceeds(ctx.oil, wx * 0.021 + 53.1, wy * 0.024 - 41.7, 0.64)) {
          cells[rowOff | lx] = makeCell(Mat.NATURAL_GAS, wx, wy);
          continue;
        }
      }

      // Ore veins: Copper, Iron, Gold
      if (wy >= 160) {
        if (ridged2Exceeds(ctx.ore, wx * 0.042, wy * 0.042, 0.86)) {
          mat = Mat.IRON;
        } else if (wy <= 1100 && ridged2Exceeds(ctx.ore, wx * 0.046 + 19.3, wy * 0.046 - 11.7, 0.87)) {
          mat = Mat.COPPER;
        } else if (wy >= 650 && ridged2Exceeds(ctx.ore, wx * 0.052 - 37.2, wy * 0.052 + 29.4, 0.895)) {
          mat = Mat.GOLD;
        }
      }

      // Moss grotto wall moss & crystal cathedral wall quartz
      if (wy >= Y_CAVES_START && caveVal > caveThresh - 0.045) {
        const subBiome = sampleCaveBiomeCached(lx, ly);
        if (subBiome === 'crystal_cathedral' && ctx.ore.noise2D(wx * 0.09, wy * 0.09) > 0.35) {
          mat = Mat.QUARTZ;
        } else if (subBiome === 'moss_grotto' && ctx.ore.noise2D(wx * 0.08, wy * 0.08) > 0.45) {
          mat = Mat.GLOWING_MOSS;
        }
      }

      cells[rowOff | lx] = makeCell(mat, wx, wy);
    }
  }

  // ---------------------------------------------------------------------------
  // GIANT QUARTZ GEODES IN DEEP CORE (seamless across chunk boundaries)
  // ---------------------------------------------------------------------------
  for (const g of geodes) {
    const gx0 = Math.max(x0, g.cx - g.rx - 4);
    const gx1 = Math.min(x1, g.cx + g.rx + 4);
    const gy0 = Math.max(y0, g.cy - g.ry - 4);
    const gy1 = Math.min(y1, g.cy + g.ry + 4);

    for (let wy = gy0; wy <= gy1; wy++) {
      const ly = wy - y0;
      const rowOff = ly << 7;
      const ny = (wy - g.cy) / g.ry;
      for (let wx = gx0; wx <= gx1; wx++) {
        const lx = wx - x0;
        const nx = (wx - g.cx) / g.rx;
        const r = Math.sqrt(nx * nx + ny * ny);
        const facet = ctx.ore.noise2D(wx * 0.14 + (g.seedVal & 31), wy * 0.14) * 0.14;
        const eff = r + facet;
        if (eff > 1.06) continue;

        if (eff > 0.84) {
          cells[rowOff | lx] = makeCell(Mat.OBSIDIAN, wx, wy, 140);
        } else if (eff > 0.56) {
          cells[rowOff | lx] = makeCell(Mat.QUARTZ, wx, wy, 90);
        } else {
          cells[rowOff | lx] = makeCell(Mat.AIR, wx, wy, 110);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // CROSS-CHUNK SURFACE FLORA, TREES, BOULDERS, LOGS, KELP, PILLARS, & VENTS
  // ---------------------------------------------------------------------------
  if (y1 >= minSurfY - 116 && y0 <= maxSurfY + 24) {
    // 1. Wildflowers & forest mossy patches (strictly exclude Spawn Campsite glade wx = -28..+28)
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      const wx = x0 + lx;
      if (wx >= -28 && wx <= 28) continue;
      const sy = surfYs[lx];
      const biome = surfBiomes[lx];
      if ((biome === 'meadow' || biome === 'forest') && sy <= Y_SEA_LEVEL - 6) {
        const fh = hashInt(wx, seed ^ 0xf10e12);
        const chance = biome === 'meadow' ? 0.07 : 0.025;
        if ((fh & 0xffff) / 65536 < chance) {
          stampCell(cells, x0, y0, wx, sy - 1, Mat.WILDFLOWER, undefined, true);
          if (((fh >>> 16) & 3) === 0) {
            stampCell(cells, x0, y0, wx, sy - 2, Mat.WILDFLOWER, undefined, true);
          }
        } else if (biome === 'forest' && (fh & 255) === 0) {
          // Subtle luminous mossy ground tufts on ancient forest floor
          stampCell(cells, x0, y0, wx, sy - 1, Mat.GLOWING_MOSS, undefined, true);
        }
      }
    }

    // 2. Sparse world-scale trees in wide world-space slots (rare landmarks, open sky between)
    const treeSlotW = 52;
    const slot0 = Math.floor((x0 - 36) / treeSlotW);
    const slot1 = Math.floor((x1 + 36) / treeSlotW);

    for (let s = slot0; s <= slot1; s++) {
      const h = hashInt(s, seed ^ 0x71ee5);
      const tx = s * treeSlotW + 3 + ((h >>> 16) % (treeSlotW - 6));
      // Keep Spawn Homestead glade (-50..+80) free of random trees
      if (tx >= -50 && tx <= 80) continue;

      const w = computeSurfaceWeights(ctx, tx);
      const biome = w.dominant;
      const sy = computeSurfaceYFromContext(ctx, tx, w);

      const roll = (h & 0xffff) / 65536;
      if (biome === 'meadow' && sy <= Y_SEA_LEVEL - 7) {
        if (roll < 0.30) {
          const kindRoll = (h >>> 16) % 10;
          if (kindRoll < 4) {
            const height = 28 + ((h >>> 8) % 15); // 28..42
            const trunkW = height >= 36 ? 4 : 3; // 3..4
            const canopyR = 11 + ((h >>> 12) % 6); // 11..16
            stampOakTree(cells, x0, y0, tx, sy, height, canopyR, trunkW, Mat.HARDWOOD, false, h);
          } else if (kindRoll < 7) {
            const height = 26 + ((h >>> 8) % 12); // 26..37
            stampBirchTree(cells, x0, y0, tx, sy, height, h);
          } else if (kindRoll < 9) {
            const height = 38 + ((h >>> 8) % 18); // 38..55
            stampConiferTree(cells, x0, y0, tx, sy, height, 3, h);
          } else {
            const height = 28 + ((h >>> 8) % 10); // 28..37
            stampWeepingWillow(cells, x0, y0, tx, sy, height, h);
          }
        }
      } else if (biome === 'forest' && sy <= Y_SEA_LEVEL - 5) {
        if (roll < 0.56) {
          const isConifer = ((h >>> 24) & 1) === 0;
          if (isConifer) {
            const height = 55 + ((h >>> 8) % 34); // 55..88px towering redwoods
            const trunkW = 4 + ((h >>> 15) % 3); // 4..6
            stampConiferTree(cells, x0, y0, tx, sy, height, trunkW, h);
          } else {
            const height = 40 + ((h >>> 8) % 21); // 40..60px grand oaks
            const canopyR = 15 + ((h >>> 12) % 6); // 15..20
            stampOakTree(cells, x0, y0, tx, sy, height, canopyR, 4, Mat.HARDWOOD, true, h);
          }
        }
      } else if (biome === 'canyon_desert' && sy >= Y_SEA_LEVEL - 9 && sy <= Y_SEA_LEVEL - 2) {
        if (roll < 0.24) {
          const height = 24 + ((h >>> 8) % 13); // 24..36
          const lean = ((h >>> 20) & 1) === 0 ? 1 : -1;
          stampOasisPalm(cells, x0, y0, tx, sy, height, lean);
        }
      } else if (biome === 'alpine_glacier' && sy < -45) {
        // Rare cascading alpine waterfalls from high glacial cliffs
        if (roll < 0.08) {
          const dropLen = 26 + ((h >>> 8) % 30);
          for (let dy = 0; dy < dropLen; dy++) {
            const wy = sy + dy;
            stampCell(cells, x0, y0, tx, wy, Mat.WATER, 6, true);
            stampCell(cells, x0, y0, tx + 1, wy, Mat.WATER, 6, true);
          }
        }
      }
    }

    // 2b. Deterministic framing trees outside the Spawn Homestead at wx = -54 and wx = +86
    if (x1 >= -80 && x0 <= 112) {
      const wLeft = computeSurfaceWeights(ctx, -54);
      const syLeft = computeSurfaceYFromContext(ctx, -54, wLeft);
      stampOakTree(cells, x0, y0, -54, syLeft, 36, 12, 4, Mat.HARDWOOD, false, hashInt(-54, seed ^ 0xca40));

      const wRight = computeSurfaceWeights(ctx, 86);
      const syRight = computeSurfaceYFromContext(ctx, 86, wRight);
      stampConiferTree(cells, x0, y0, 86, syRight, 46, 4, hashInt(86, seed ^ 0xca41));
    }

    // 2c. Rare meadow boulders & forest fallen timber (wide world-space slots)
    const propSlotW = 64;
    const pSlot0 = Math.floor((x0 - 20) / propSlotW);
    const pSlot1 = Math.floor((x1 + 20) / propSlotW);
    for (let s = pSlot0; s <= pSlot1; s++) {
      const ph = hashInt(s, seed ^ 0xb01de4);
      const px = s * propSlotW + 12 + ((ph >>> 12) % (propSlotW - 24));
      if (px >= -46 && px <= 46) continue;
      const w = computeSurfaceWeights(ctx, px);
      const sy = computeSurfaceYFromContext(ctx, px, w);
      const roll = (ph & 0xffff) / 65536;

      if (w.dominant === 'meadow' && sy <= Y_SEA_LEVEL - 4 && roll < 0.16) {
        const rx = 3 + ((ph >>> 8) % 3);
        const ry = 2 + ((ph >>> 10) % 2);
        stampMeadowBoulder(cells, x0, y0, px, sy, rx, ry, ph);
      } else if (w.dominant === 'forest' && sy <= Y_SEA_LEVEL - 5 && roll < 0.18) {
        const len = 8 + ((ph >>> 8) % 9);
        stampFallenLog(cells, x0, y0, px, sy, len, ph);
      }
    }

    // 3. Ocean Kelp Forests (sparse underwater groves)
    const kelpSlotW = 10;
    const kSlot0 = Math.floor((x0 - 4) / kelpSlotW);
    const kSlot1 = Math.floor((x1 + 4) / kelpSlotW);
    for (let s = kSlot0; s <= kSlot1; s++) {
      const kh = hashInt(s, seed ^ 0x4e1b);
      const kx = s * kelpSlotW + ((kh >>> 12) % kelpSlotW);
      const groveDensity = ctx.moisture.noise2D(kx * 0.014, -7.2) * 0.5 + 0.5;
      if (hashFloat(s, seed ^ 0x4e1c) > 0.12 + groveDensity * 0.30) continue;
      const w = computeSurfaceWeights(ctx, kx);
      if (w.dominant !== 'ocean') continue;
      const sy = computeSurfaceYFromContext(ctx, kx, w);
      const waterDepth = sy - Y_SEA_LEVEL;
      if (waterDepth < 16) continue;
      const kelpH = Math.min(waterDepth - 5, 14 + ((kh >>> 4) % 26));
      const phase = ((kh >>> 16) & 255) * 0.05;
      for (let dy = 1; dy <= kelpH; dy++) {
        const wy = sy - dy;
        const sway = Math.round(Math.sin(dy * 0.32 + phase));
        stampCell(cells, x0, y0, kx + sway, wy, Mat.KELP, 16);
      }
    }

    // 4. Ancient weathered submerged SANDSTONE/GRANITE pillars on ocean floor
    const pillarSlotW = 115;
    const plSlot0 = Math.floor((x0 - 12) / pillarSlotW);
    const plSlot1 = Math.floor((x1 + 12) / pillarSlotW);
    for (let s = plSlot0; s <= plSlot1; s++) {
      if (hashFloat(s, seed ^ 0x911a4) > 0.30) continue;
      const plh = hashInt(s, seed ^ 0x911a5);
      const plx = s * pillarSlotW + 20 + ((plh >>> 12) % (pillarSlotW - 40));
      const w = computeSurfaceWeights(ctx, plx);
      if (w.dominant !== 'ocean') continue;
      const sy = computeSurfaceYFromContext(ctx, plx, w);
      const waterDepth = sy - Y_SEA_LEVEL;
      if (waterDepth < 34) continue;
      const pillarH = Math.min(waterDepth - 10, 18 + ((plh >>> 4) % 19));
      const halfW = 1 + ((plh >>> 10) & 1); // 3..5 cells wide
      stampSubmergedPillar(cells, x0, y0, plx, sy, pillarH, halfW, plh);
    }

    // 5. Ocean Seabed Hydrothermal Vents (macro world-space slots)
    const ventSlotW = 140;
    const vSlot0 = Math.floor((x0 - 12) / ventSlotW);
    const vSlot1 = Math.floor((x1 + 12) / ventSlotW);
    for (let s = vSlot0; s <= vSlot1; s++) {
      if (hashFloat(s, seed ^ 0x7e47) > 0.35) continue;
      const vh = hashInt(s, seed ^ 0x7e48);
      const vx = s * ventSlotW + 24 + ((vh >>> 12) % (ventSlotW - 48));
      const w = computeSurfaceWeights(ctx, vx);
      if (w.dominant !== 'ocean') continue;
      const sy = computeSurfaceYFromContext(ctx, vx, w);
      if (sy < Y_SEA_LEVEL + 42) continue;
      const ventH = 10 + ((vh >>> 4) % 9);
      stampThermalVent(cells, x0, y0, vx, sy, ventH);
    }
  }

  // ---------------------------------------------------------------------------
  // SPAWN CAMPSITE (Campfire + Guaranteed Headroom + A-Frame Tent)
  // Stamped last so framing trees/flora can never block headroom or tent walls.
  // ---------------------------------------------------------------------------
  const campY = ctx.spawnCampY;
  if (x0 <= 70 && x1 >= -24 && y0 <= campY + 4 && y1 >= campY - 48) {
    stampSpawnCampsite(cells, x0, y0, campY);
  }

  return cells;
}

export { hashFloat2D };

import { CHUNK_CELLS, CHUNK_SIZE, hashVariant, packCell } from '../sim/cell.ts';
import { Mat, MAT_DEFAULT_TEMP } from '../sim/materials.ts';
import {
  type BiomeId,
  type WorldGenConfig,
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

type SurfaceBiome =
  | 'meadow'
  | 'forest'
  | 'canyon_desert'
  | 'alpine_glacier'
  | 'aurora'
  | 'barren'
  | 'cherry'
  | 'bamboo_forest'
  | 'autumn_woods'
  | 'swamp'
  | 'redwood_highlands'
  | 'snowy_taiga'
  | 'ocean';

interface SurfaceWeights {
  meadow: number;
  forest: number;
  canyon: number;
  alpine: number;
  aurora: number;
  barren: number;
  cherry: number;
  bamboo: number;
  autumn: number;
  swamp: number;
  redwood: number;
  taiga: number;
  ocean: number;
  dominant: SurfaceBiome;
}

function computeSurfaceWeights(ctx: SeedContext, wx: number): SurfaceWeights {
  const sx = wx * 0.00055;
  // Spawn meadow bias around wx = 0 so initial landing & campsite are always pleasant sunlit meadow
  const spawnFactor = Math.exp(-(wx * wx) / (200 * 200));
  const awayFromSpawn = smoothstep(130, 220, Math.abs(wx));

  const continental = ctx.continental.fbm(sx, 1.3, 3) + 0.55 * spawnFactor;
  const temp = ctx.temperature.fbm(sx + 17.4, -4.1, 3) * (1 - 0.8 * spawnFactor);
  const moist = ctx.moisture.fbm(sx - 23.8, 9.2, 3) * (1 - 0.8 * spawnFactor);
  const auroraBand = ctx.cloud.fbm(sx * 0.8 + 41.7, -13.5, 2);
  const barrenPocket = ctx.core.fbm(sx * 1.15 - 19.3, 6.4, 2);
  const cherryPocket = ctx.cloud.fbm(sx * 1.1 + 7.2, 11.4, 2);
  const bambooPocket = ctx.ore.fbm(sx * 0.95 - 31.1, 4.8, 2);
  const autumnPocket = ctx.oil.fbm(sx * 0.9 + 27.3, -8.2, 2);
  const swampPocket = ctx.caveA.fbm(sx * 1.05 + 14.6, 19.1, 2);
  const redwoodPocket = ctx.caveB.fbm(sx * 0.85 - 22.7, -16.4, 2);
  const taigaPocket = ctx.space.fbm(sx * 0.9 + 9.1, 3.7, 2);

  // Crisp coastal drop-off ocean blend from continentalness
  const ocean = 1 - smoothstep(-0.3, -0.08, continental);
  const land = 1 - ocean;

  // Land biome weights driven by macro temperature, moisture, and regional bands
  const alpineRaw = smoothstep(-0.08, -0.34, temp) * smoothstep(0.22, -0.08, auroraBand);
  const auroraRaw = smoothstep(-0.06, -0.30, temp) * smoothstep(-0.08, 0.22, auroraBand) * awayFromSpawn;
  const canyonRaw = smoothstep(0.08, 0.34, temp) * smoothstep(0.18, -0.14, moist);
  const barrenRaw = smoothstep(0.06, 0.28, barrenPocket) * smoothstep(0.16, -0.16, moist) * awayFromSpawn;
  const cherryRaw = smoothstep(0.05, 0.28, cherryPocket) * smoothstep(-0.18, 0.12, temp) * smoothstep(0.26, -0.04, temp) * awayFromSpawn;
  const bambooRaw = smoothstep(-0.02, 0.2, bambooPocket) * smoothstep(-0.14, 0.14, moist) * smoothstep(-0.2, 0.12, temp) * awayFromSpawn;
  const autumnRaw = smoothstep(0.05, 0.28, autumnPocket) * smoothstep(-0.22, 0.10, temp) * smoothstep(0.20, -0.12, temp) * awayFromSpawn;
  const swampRaw = smoothstep(0.06, 0.28, swampPocket) * smoothstep(0.02, 0.32, moist) * awayFromSpawn;
  const redwoodRaw = smoothstep(0.06, 0.28, redwoodPocket) * smoothstep(-0.04, 0.28, moist) * smoothstep(0.18, -0.18, temp) * awayFromSpawn;
  const taigaRaw = smoothstep(-0.03, -0.20, temp) * smoothstep(-0.08, 0.16, taigaPocket) * awayFromSpawn;
  const forestRaw = smoothstep(0.05, 0.32, moist) * smoothstep(-0.32, -0.05, temp);
  const meadowRaw = Math.max(
    0.08,
    1 -
      Math.min(
        1,
        alpineRaw * 0.95 +
          auroraRaw * 0.95 +
          canyonRaw * 0.95 +
          barrenRaw * 0.95 +
          cherryRaw * 0.9 +
          bambooRaw * 0.9 +
          autumnRaw * 0.9 +
          swampRaw * 0.9 +
          redwoodRaw * 0.9 +
          taigaRaw * 0.92 +
          forestRaw * 0.85
      )
  );

  const landSum =
    alpineRaw +
    auroraRaw +
    canyonRaw +
    barrenRaw +
    cherryRaw +
    bambooRaw +
    autumnRaw +
    swampRaw +
    redwoodRaw +
    taigaRaw +
    forestRaw +
    meadowRaw;
  const inv = landSum > 0 ? land / landSum : 0;

  const meadow = meadowRaw * inv;
  const forest = forestRaw * inv;
  const canyon = canyonRaw * inv;
  const alpine = alpineRaw * inv;
  const aurora = auroraRaw * inv;
  const barren = barrenRaw * inv;
  const cherry = cherryRaw * inv;
  const bamboo = bambooRaw * inv;
  const autumn = autumnRaw * inv;
  const swamp = swampRaw * inv;
  const redwood = redwoodRaw * inv;
  const taiga = taigaRaw * inv;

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
  if (aurora > best) {
    best = aurora;
    dominant = 'aurora';
  }
  if (barren > best) {
    best = barren;
    dominant = 'barren';
  }
  if (cherry > best) {
    best = cherry;
    dominant = 'cherry';
  }
  if (bamboo > best) {
    best = bamboo;
    dominant = 'bamboo_forest';
  }
  if (autumn > best) {
    best = autumn;
    dominant = 'autumn_woods';
  }
  if (swamp > best) {
    best = swamp;
    dominant = 'swamp';
  }
  if (redwood > best) {
    best = redwood;
    dominant = 'redwood_highlands';
  }
  if (taiga > best) {
    best = taiga;
    dominant = 'snowy_taiga';
  }
  if (ocean > best) {
    dominant = 'ocean';
  }

  return { meadow, forest, canyon, alpine, aurora, barren, cherry, bamboo, autumn, swamp, redwood, taiga, ocean, dominant };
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

  // Rolling boreal aurora tundra ridges
  const hAurora = -8 + nBroad * 34 + nDetail * 7;

  // Jagged volcanic-ash & basalt barren wastes
  const barrenCrag = ctx.terrainA.ridged(wx * 0.004, -9.1, 3);
  const hBarren = 6 + nBroad * 28 - barrenCrag * 22 + nDetail * 9;

  // Crisp deep ocean seabed well below Y_SEA_LEVEL (40)
  const hOcean = 156 + nBroad * 48 + nDetail * 8;

  return (
    w.meadow * hMeadow +
    w.forest * hForest +
    w.canyon * hCanyon +
    w.alpine * hAlpine +
    w.aurora * hAurora +
    w.barren * hBarren +
    w.cherry * hMeadow +
    w.bamboo * (hForest - 4) +
    w.autumn * hForest +
    w.swamp * (Y_SEA_LEVEL - 8 + nBroad * 6 + nDetail * 3) +
    w.redwood * (hAlpine * 0.45 + hForest * 0.55) +
    w.taiga * (hAlpine * 0.28 + hForest * 0.72) +
    w.ocean * hOcean
  );
}

function computeSurfaceYFromContext(
  ctx: SeedContext,
  wx: number,
  w: SurfaceWeights,
  terrainScale = 1.0
): number {
  const raw = computeRawSurfaceY(ctx, wx, w) * terrainScale;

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
  aurora: '#348c86',
  barren: '#4a4648',
  cherry: '#e89ab8',
  bamboo_forest: '#4b8f4e',
  autumn_woods: '#c96b2b',
  swamp: '#3a5743',
  redwood_highlands: '#2e4d2c',
  snowy_taiga: '#d8e8f0',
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

function isCaveAirFromCache(
  lx: number,
  ly: number,
  wy: number,
  surfY: number,
  caveDensity = 1.0
): boolean {
  if (caveDensity <= 0.01 || wy < surfY + 36 || wy >= Y_DEEP_CORE) return false;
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
  return val > caveThresholdAt(wy, surfY) - (caveDensity - 1.0) * 0.22;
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
  treeHash: number,
  leafMat: Mat = Mat.LEAVES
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
        stampCell(cells, x0, y0, tx + ox + dx, topY + oy + dy, leafMat, undefined, true);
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

function stampSaguaroCactus(
  cells: Uint32Array,
  x0: number,
  y0: number,
  tx: number,
  surfY: number,
  height: number,
  treeHash: number
): void {
  // Woody root base & 3px ribbed succulent column
  for (let dy = -1; dy < height; dy++) {
    const wy = surfY - 1 - dy;
    const mat = dy <= 1 ? Mat.HARDWOOD : Mat.LEAVES;
    stampCell(cells, x0, y0, tx - 1, wy, mat);
    stampCell(cells, x0, y0, tx, wy, dy <= 2 ? Mat.HARDWOOD : Mat.LEAVES);
    stampCell(cells, x0, y0, tx + 1, wy, mat);
  }
  // Rounded cactus crown
  stampCell(cells, x0, y0, tx, surfY - 1 - height, Mat.LEAVES);

  // 1-2 upward-curving saguaro arms
  const armCount = (treeHash & 3) === 0 ? 1 : 2;
  for (let a = 0; a < armCount; a++) {
    const dir = a === 0 ? ((treeHash & 4) === 0 ? -1 : 1) : ((treeHash & 4) === 0 ? 1 : -1);
    const armY = surfY - 1 - Math.round(height * (a === 0 ? 0.48 : 0.62));
    const reach = 4 + ((treeHash >>> (6 + a * 3)) % 3);
    const armH = 5 + ((treeHash >>> (10 + a * 3)) % 6);
    for (let dx = 1; dx <= reach; dx++) {
      stampCell(cells, x0, y0, tx + dir * dx, armY, Mat.LEAVES);
      stampCell(cells, x0, y0, tx + dir * dx, armY - 1, Mat.LEAVES);
    }
    for (let dy = 0; dy < armH; dy++) {
      stampCell(cells, x0, y0, tx + dir * reach, armY - dy, Mat.LEAVES);
      stampCell(cells, x0, y0, tx + dir * (reach - 1), armY - dy, Mat.LEAVES);
    }
  }
}

function stampFrostPine(
  cells: Uint32Array,
  x0: number,
  y0: number,
  tx: number,
  surfY: number,
  height: number,
  treeHash: number
): void {
  for (let dy = -2; dy < height; dy++) {
    const wy = surfY - 1 - dy;
    const w = dy <= 2 ? 3 : 2;
    const left = tx - (w >> 1);
    for (let dx = 0; dx < w; dx++) {
      stampCell(cells, x0, y0, left + dx, wy, Mat.SOFTWOOD);
    }
  }

  const tiers = 5;
  const crownStart = Math.round(height * 0.25);
  const tierStep = (height - crownStart + 4) / tiers;
  for (let tier = 0; tier < tiers; tier++) {
    const tierBase = crownStart + Math.round(tier * tierStep);
    const tierH = Math.max(5, Math.round(tierStep * 1.45));
    const maxW = Math.max(3, Math.round((1.05 - (tier / (tiers - 1)) * 0.78) * (height * 0.20)));
    for (let row = 0; row < tierH; row++) {
      const halfW = Math.max(1, Math.round(maxW * (1 - row / tierH)));
      const wy = surfY - tierBase - row;
      for (let dx = -halfW; dx <= halfW; dx++) {
        if (Math.abs(dx) === halfW && (hash2D(tx + dx, wy, treeHash) & 3) === 0) continue;
        const isSnowCap = row >= tierH - 2 && (hash2D(tx + dx, wy, treeHash ^ 0xf057) & 3) !== 0;
        stampCell(cells, x0, y0, tx + dx, wy, isSnowCap ? Mat.SNOW : Mat.LEAVES, isSnowCap ? -8 : undefined, true);
      }
    }
  }
  stampCell(cells, x0, y0, tx, surfY - height - 2, Mat.SNOW, -8, true);
  stampCell(cells, x0, y0, tx, surfY - height - 3, Mat.SNOW, -8, true);
}

function stampAuroraPine(
  cells: Uint32Array,
  x0: number,
  y0: number,
  tx: number,
  surfY: number,
  height: number,
  treeHash: number
): void {
  for (let dy = -2; dy < height; dy++) {
    const wy = surfY - 1 - dy;
    const w = dy <= 3 ? 3 : 2;
    const left = tx - (w >> 1);
    for (let dx = 0; dx < w; dx++) {
      stampCell(cells, x0, y0, left + dx, wy, Mat.SOFTWOOD);
    }
  }

  const tiers = 6;
  const crownStart = Math.round(height * 0.22);
  const tierStep = (height - crownStart + 5) / tiers;
  for (let tier = 0; tier < tiers; tier++) {
    const tierBase = crownStart + Math.round(tier * tierStep);
    const tierH = Math.max(6, Math.round(tierStep * 1.5));
    const maxW = Math.max(4, Math.round((1.1 - (tier / (tiers - 1)) * 0.8) * (height * 0.22)));
    for (let row = 0; row < tierH; row++) {
      const halfW = Math.max(1, Math.round(maxW * (1 - row / tierH)));
      const wy = surfY - tierBase - row;
      for (let dx = -halfW; dx <= halfW; dx++) {
        const h = hash2D(tx + dx, wy, treeHash);
        if (Math.abs(dx) === halfW && (h & 3) === 0) continue;
        let mat = Mat.LEAVES;
        if (row >= tierH - 1 && (h & 3) === 0) {
          mat = Mat.SNOW;
        } else if ((h & 31) === 0) {
          mat = Mat.LUMEN_CRYSTAL;
        } else if ((h & 15) === 1) {
          mat = Mat.GLOWING_MOSS;
        }
        stampCell(cells, x0, y0, tx + dx, wy, mat, mat === Mat.SNOW ? -6 : undefined, true);
      }
    }
  }
  stampCell(cells, x0, y0, tx, surfY - height - 2, Mat.LUMEN_CRYSTAL, undefined, true);
  stampCell(cells, x0, y0, tx, surfY - height - 3, Mat.LUMEN_CRYSTAL, undefined, true);
}

function stampAuroraWillow(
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
  const canopyR = 12;
  for (let dy = -7; dy <= 5; dy++) {
    for (let dx = -canopyR; dx <= canopyR; dx++) {
      const d2 = (dx * dx) / (canopyR * canopyR) + (dy * dy) / 54;
      if (d2 > 1) continue;
      const h = hash2D(topX + dx, topY + dy, treeHash);
      if (d2 > 0.78 && (h & 3) === 0) continue;
      const mat = (h & 15) === 0 ? Mat.LUMEN_CRYSTAL : (h & 7) === 1 ? Mat.GLOWING_MOSS : Mat.LEAVES;
      stampCell(cells, x0, y0, topX + dx, topY + dy, mat, undefined, true);
    }
  }
  // Luminous drooping frost-willow curtains
  for (let dx = -canopyR + 1; dx <= canopyR - 1; dx += 2) {
    const vh = hashInt(topX + dx, treeHash ^ 0x811a);
    const len = 7 + (vh % 10);
    for (let k = 1; k <= len; k++) {
      const mat = k === len && (vh & 3) === 0 ? Mat.LUMEN_CRYSTAL : (k & 1) === 0 ? Mat.GLOWING_MOSS : Mat.LEAVES;
      stampCell(cells, x0, y0, topX + dx, topY + 4 + k, mat, undefined, true);
    }
  }
}

function stampDeadSnag(
  cells: Uint32Array,
  x0: number,
  y0: number,
  tx: number,
  surfY: number,
  height: number,
  treeHash: number
): void {
  const lean = (treeHash & 1) === 0 ? 1 : -1;
  let topX = tx;
  for (let dy = -1; dy < height; dy++) {
    const wy = surfY - 1 - dy;
    const bend = dy > 4 ? Math.round(Math.sin((dy / height) * Math.PI * 0.85) * 3 * lean) : 0;
    topX = tx + bend;
    const w = dy <= 2 ? 3 : dy > height * 0.7 ? 1 : 2;
    for (let dx = 0; dx < w; dx++) {
      stampCell(cells, x0, y0, topX + dx - (w >> 1), wy, Mat.HARDWOOD);
    }
  }
  // 1-2 crooked leafless limbs
  const branchCount = 1 + ((treeHash >>> 3) & 1);
  for (let b = 0; b < branchCount; b++) {
    const bDir = b === 0 ? lean : -lean;
    const startY = surfY - 1 - Math.round(height * (0.48 + b * 0.22));
    const len = 4 + ((treeHash >>> (6 + b * 3)) % 5);
    for (let k = 1; k <= len; k++) {
      const bx = topX + bDir * k;
      const by = startY - Math.round(k * 0.65);
      stampCell(cells, x0, y0, bx, by, Mat.HARDWOOD);
    }
  }
}

function stampBambooStalk(
  cells: Uint32Array,
  x0: number,
  y0: number,
  tx: number,
  surfY: number,
  height: number,
  treeHash: number
): void {
  const lean = (treeHash & 1) === 0 ? 1 : -1;
  for (let dy = -1; dy < height; dy++) {
    const wy = surfY - 1 - dy;
    const sway = dy > 10 ? Math.round(((dy - 10) / height) * 2 * lean) : 0;
    const sx = tx + sway;
    // Alternating bamboo nodes every 5 cells
    const isNode = dy > 2 && dy % 5 === 0;
    stampCell(cells, x0, y0, sx, wy, isNode ? Mat.HARDWOOD : Mat.SOFTWOOD);
    if (dy < 8) stampCell(cells, x0, y0, sx + 1, wy, Mat.SOFTWOOD);
    if (isNode && dy > height * 0.45) {
      const side = ((dy / 5 + treeHash) & 1) === 0 ? 1 : -1;
      for (let k = 1; k <= 4; k++) {
        stampCell(cells, x0, y0, sx + side * k, wy - (k >> 1), Mat.LEAVES, undefined, true);
      }
    }
  }
  // Feathery bamboo crown
  const topX = tx + 2 * lean;
  const topY = surfY - height;
  for (let dy = -3; dy <= 2; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      if (dx * dx + dy * dy * 2 <= 18) {
        stampCell(cells, x0, y0, topX + dx, topY + dy, Mat.LEAVES, undefined, true);
      }
    }
  }
}

function stampSwampCypress(
  cells: Uint32Array,
  x0: number,
  y0: number,
  tx: number,
  surfY: number,
  height: number,
  treeHash: number
): void {
  // Wide flared buttress trunk for marshy soil
  for (let dy = -3; dy < height; dy++) {
    const wy = surfY - 1 - dy;
    const flare = dy <= 2 ? 3 : dy <= 6 ? 1 : 0;
    for (let dx = -1 - flare; dx <= 1 + flare; dx++) {
      stampCell(cells, x0, y0, tx + dx, wy, Mat.HARDWOOD);
    }
  }
  stampTreeRoots(cells, x0, y0, tx, surfY, 3, Mat.HARDWOOD, treeHash);
  // Broad flat cypress canopy with hanging Spanish moss / vines
  const topY = surfY - height;
  for (let dy = -4; dy <= 2; dy++) {
    const halfW = 13 - Math.abs(dy) * 2;
    for (let dx = -halfW; dx <= halfW; dx++) {
      if ((hash2D(tx + dx, topY + dy, treeHash) & 7) === 0 && Math.abs(dx) > halfW - 3) continue;
      stampCell(cells, x0, y0, tx + dx, topY + dy, Mat.LEAVES, undefined, true);
    }
  }
  for (let dx = -11; dx <= 11; dx += 3) {
    const vh = hashInt(tx + dx, treeHash ^ 0x53a9);
    if ((vh & 3) > 1) continue;
    const len = 5 + ((vh >>> 3) % 10);
    for (let k = 1; k <= len; k++) {
      stampCell(cells, x0, y0, tx + dx, topY + 2 + k, Mat.VINE, undefined, true);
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

export const STRUCTURE_NAMES = [
  'Ruined Watchtower',
  'Lumen Shrine',
  'Sandstone Arch',
  'Timber Outpost',
  'Guard Tower',
  'Stone Castle',
  'Big Striped Tent',
  'Wooden Gallows',
  'Grand Citadel',
] as const;

const STRUCTURE_SLOT_W = 340;

function isNearFixedStructure(ctx: SeedContext, seed: number, wx: number, margin = 18): boolean {
  const firstSlot = Math.floor((wx - 140 - margin) / STRUCTURE_SLOT_W);
  const lastSlot = Math.floor((wx + 140 + margin) / STRUCTURE_SLOT_W);
  for (let slot = firstSlot; slot <= lastSlot; slot++) {
    const h = hashInt(slot, seed ^ 0x57a0);
    if ((h & 0xff) > 142) continue;
    const cx = slot * STRUCTURE_SLOT_W + 80 + ((h >>> 8) % (STRUCTURE_SLOT_W - 160));
    if (cx >= -100 && cx <= 130) continue;
    const w = computeSurfaceWeights(ctx, cx);
    if (w.ocean > 0.45 || w.alpine > 0.18) continue;
    const kind = (h >>> 16) % 9;
    const halfW = kind === 8 ? 124 : 33;
    if (Math.abs(wx - cx) <= halfW + margin) return true;
  }
  return false;
}

function stampFixedStructures(
  cells: Uint32Array,
  seed: number,
  ctx: SeedContext,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  terrainScale: number
): void {
  const SLOT_W = STRUCTURE_SLOT_W;
  const firstSlot = Math.floor((x0 - 140) / SLOT_W);
  const lastSlot = Math.floor((x1 + 140) / SLOT_W);

  const put = (wx: number, wy: number, mat: Mat, temp = 20): void => {
    if (wx < x0 || wx > x1 || wy < y0 || wy > y1) return;
    const lx = wx - x0;
    const ly = wy - y0;
    cells[(ly << 7) + lx] = packCell(mat, temp, hashVariant(wx, wy));
  };

  const getColSy = (px: number): number => {
    const colW = computeSurfaceWeights(ctx, px);
    return computeSurfaceYFromContext(ctx, px, colW, terrainScale);
  };

  for (let slot = firstSlot; slot <= lastSlot; slot++) {
    const h = hashInt(slot, seed ^ 0x57a0);
    if ((h & 0xff) > 142) continue; // ~55% of slots have a landmark structure

    const cx = slot * SLOT_W + 80 + ((h >>> 8) % (SLOT_W - 160));
    if (cx >= -100 && cx <= 130) continue; // keep spawn glade clear

    const w = computeSurfaceWeights(ctx, cx);
    if (w.ocean > 0.45 || w.alpine > 0.18) continue; // skip deep ocean & alpine glacier tarns
    const sy = computeSurfaceYFromContext(ctx, cx, w, terrainScale);
    if (y0 > sy + 40 || y1 < sy - 150) continue;

    const kind = (h >>> 16) % 9;
    stampStructureAt(kind, cx, sy, seed, put, getColSy);
  }
}

export function stampStructureAt(
  kind: number,
  cx: number,
  sy: number,
  seed: number,
  put: (wx: number, wy: number, mat: Mat, temp?: number) => void,
  getColSy?: (wx: number) => number
): void {

  const rect = (rx: number, ry: number, rw: number, rh: number, mat: Mat, temp = 20): void => {
    for (let dy = 0; dy < rh; dy++) {
      for (let dx = 0; dx < rw; dx++) {
        put(rx + dx, ry + dy, mat, temp);
      }
    }
  };

  const brickRect = (
    rx: number,
    ry: number,
    rw: number,
    rh: number,
    mainMat: Mat,
    altMat: Mat,
    bw = 5,
    bh = 3
  ): void => {
    for (let dy = 0; dy < rh; dy++) {
      const rowIdx = Math.floor(dy / bh);
      const isHSeam = dy % bh === bh - 1;
      const offset = (rowIdx & 1) * (bw >> 1);
      for (let dx = 0; dx < rw; dx++) {
        const isVSeam = (dx + offset) % bw === bw - 1;
        put(rx + dx, ry + dy, isHSeam || isVSeam ? altMat : mainMat);
      }
    }
  };

  const anchorFoundation = (leftX: number, rightX: number, baseY: number, pillarMat: Mat, trimMat: Mat): void => {
    // Solid 2-thick plinth across base
    brickRect(leftX, baseY, rightX - leftX + 1, 2, pillarMat, trimMat, 4, 2);
    // Drop sturdy 2-wide pillars with flared capitals at edges and every 8 cells
    const span = rightX - leftX;
    const step = span > 24 ? 8 : Math.max(6, Math.floor(span / 2));
    for (let px = leftX + 1; px <= rightX - 1; px += step) {
      const colSy = getColSy ? getColSy(px) : baseY + 6;
      const endY = Math.min(colSy + 4, baseY + 26);
      if (endY > baseY + 2) {
        // Flared capital under the plinth
        put(px - 1, baseY + 2, trimMat);
        put(px + 2, baseY + 2, trimMat);
        for (let wy = baseY + 2; wy <= endY; wy++) {
          put(px, wy, pillarMat);
          put(px + 1, wy, (wy & 1) === 0 ? trimMat : pillarMat);
        }
      }
    }
  };

  // ---------------------------------------------------------------------------
  // Pixel-art sprite pen — ports the 64x56 atlas sprites (1 sprite pixel = 1 cell)
  // with the same brick/plank/fire/brazier/torch/ladder modules as the atlas.
  // ---------------------------------------------------------------------------
  const STONE_MID = Mat.GRANITE;
  const STONE_LIGHT = Mat.GRANITE;
  const STONE_HI = Mat.GRANITE;
  const STONE_SHADOW = Mat.BASALT;
  const STONE_DARK = Mat.BASALT;
  const MORTAR = Mat.BASALT;
  const VOID_WALL = Mat.BASALT;
  const WOOD_DARK = Mat.HARDWOOD;
  const WOOD_SHADOW = Mat.HARDWOOD;
  const WOOD_MID = Mat.HARDWOOD;
  const WOOD_LIGHT = Mat.SOFTWOOD;
  const SOFT_DARK = Mat.HARDWOOD;
  const SOFT_MID = Mat.SOFTWOOD;
  const SOFT_LIGHT = Mat.SOFTWOOD;
  const SOFT_HI = Mat.SANDSTONE;
  const SAND_DARK = Mat.COPPER;
  const SAND_SHADOW = Mat.COPPER;
  const SAND_MID = Mat.SANDSTONE;
  const SAND_LIGHT = Mat.SANDSTONE;
  const SAND_HI = Mat.SANDSTONE;
  const GOLD_DARK = Mat.COPPER;
  const GOLD_MID = Mat.GOLD;
  const GOLD_LIGHT = Mat.GOLD;
  const GOLD_HI = Mat.GOLD;
  const MOSS_DARK = Mat.VINE;
  const MOSS_MID = Mat.LEAVES;
  const MOSS_LIGHT = Mat.LEAVES;
  const MOSS_HI = Mat.GLOWING_MOSS;
  const CYAN_DARK = Mat.QUARTZ;
  const CYAN_MID = Mat.QUARTZ;
  const CYAN_LIGHT = Mat.LUMEN_CRYSTAL;
  const CYAN_HI = Mat.LUMEN_CRYSTAL;
  const RED_DARK = Mat.TENT_CLOTH;
  const RED_MID = Mat.TENT_CLOTH;
  const RED_LIGHT = Mat.TENT_CLOTH;
  const CREAM_SHADOW = Mat.SOFTWOOD;
  const CREAM_MID = Mat.SANDSTONE;
  const CREAM_LIGHT = Mat.SANDSTONE;
  const IRON_DARK = Mat.IRON;
  const IRON_MID = Mat.IRON;
  const IRON_LIGHT = Mat.IRON;
  const ROPE_DARK = Mat.HARDWOOD;
  const ROPE_MID = Mat.SOFTWOOD;
  const ROPE_LIGHT = Mat.SOFTWOOD;

  const FIRE_TEMP = 560;
  const EMBER_TEMP = 430;
  const CRYSTAL_TEMP = 30;

  const penTemp = (mat: Mat, temp?: number): number => {
    if (temp !== undefined) return temp;
    if (mat === Mat.FIRE) return FIRE_TEMP;
    if (mat === Mat.EMBER) return EMBER_TEMP;
    if (mat === Mat.LUMEN_CRYSTAL) return CRYSTAL_TEMP;
    return 20;
  };

  const makePen = (offX: number, offY: number) => {
    const px = (sx: number, sy: number, mat: Mat, temp?: number): void => {
      put(offX + sx, offY + sy, mat, penTemp(mat, temp));
    };
    const prect = (sx: number, sy: number, w: number, h: number, mat: Mat, temp?: number): void => {
      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          px(sx + dx, sy + dy, mat, temp);
        }
      }
    };
    const hline = (sx: number, sy: number, len: number, mat: Mat, temp?: number): void => {
      prect(sx, sy, len, 1, mat, temp);
    };
    const vline = (sx: number, sy: number, len: number, mat: Mat, temp?: number): void => {
      prect(sx, sy, 1, len, mat, temp);
    };
    const line = (ax: number, ay: number, bx: number, by: number, mat: Mat): void => {
      let cx = Math.floor(ax);
      let cy = Math.floor(ay);
      const ex = Math.floor(bx);
      const ey = Math.floor(by);
      const dx = Math.abs(ex - cx);
      const sx = cx < ex ? 1 : -1;
      const dy = -Math.abs(ey - cy);
      const sy = cy < ey ? 1 : -1;
      let err = dx + dy;
      for (;;) {
        px(cx, cy, mat);
        if (cx === ex && cy === ey) break;
        const e2 = 2 * err;
        if (e2 >= dy) {
          err += dy;
          cx += sx;
        }
        if (e2 <= dx) {
          err += dx;
          cy += sy;
        }
      }
    };
    const brickRect = (
      bx: number,
      by: number,
      w: number,
      h: number,
      base: Mat,
      hi: Mat,
      sh: Mat,
      mortar: Mat,
      bw = 5,
      bh = 3
    ): void => {
      prect(bx, by, w, h, base);
      for (let row = 0; row < h; row++) {
        const gy = by + row;
        const isHSeam = row % bh === bh - 1;
        const rowIdx = Math.floor(row / bh);
        const offset = (rowIdx % 2) * Math.floor(bw / 2);
        for (let col = 0; col < w; col++) {
          const gx = bx + col;
          const isVSeam = (col + offset) % bw === bw - 1;
          if (isHSeam || isVSeam) {
            px(gx, gy, mortar);
          } else if (row % bh === 0 && (col + offset) % bw === 0) {
            px(gx, gy, hi);
          } else if ((gx * 7 + gy * 13) % 11 === 0) {
            px(gx, gy, sh);
          } else if ((gx * 5 + gy * 17) % 19 === 0) {
            px(gx, gy, hi);
          }
        }
      }
    };
    const plankRect = (
      bx: number,
      by: number,
      w: number,
      h: number,
      base: Mat,
      hi: Mat,
      sh: Mat,
      seam: Mat,
      ph = 3
    ): void => {
      prect(bx, by, w, h, base);
      for (let row = 0; row < h; row++) {
        const gy = by + row;
        if (row % ph === ph - 1) {
          hline(bx, gy, w, seam);
        } else if (row % ph === 0) {
          for (let col = 0; col < w; col += 2) {
            if ((col + row) % 4 === 0) px(bx + col, gy, hi);
          }
        } else {
          for (let col = 0; col < w; col += 3) {
            if ((col * 3 + row) % 5 === 0) px(bx + col, gy, sh);
          }
        }
      }
    };
    const fire = (fcx: number, by: number, big = false): void => {
      const w = big ? 7 : 5;
      const half = Math.floor(w / 2);
      // Base ember bed (non-burning Torchlight so structures never catch fire)
      hline(fcx - half, by, w, Mat.EMBER);
      hline(fcx - half + 1, by - 1, w - 2, Mat.TORCH);
      hline(fcx - half + 1, by, w - 2, Mat.TORCH);
      // Core flame
      prect(fcx - 1, by - 2, 3, 2, Mat.TORCH);
      px(fcx, by - 1, Mat.EMBER);
      // Flame tip
      px(fcx, by - 3, Mat.TORCH);
      if (big) {
        px(fcx - 1, by - 4, Mat.EMBER);
        px(fcx + 1, by - 3, Mat.TORCH);
        px(fcx, by - 4, Mat.TORCH);
      }
      // Floating pixel sparks
      px(fcx - 2, by - 5, Mat.TORCH);
      px(fcx + 2, by - 4, Mat.TORCH);
    };
    const brazier = (bcx: number, by: number): void => {
      px(bcx - 2, by, IRON_DARK);
      px(bcx + 2, by, IRON_DARK);
      px(bcx - 2, by - 1, IRON_MID);
      px(bcx + 2, by - 1, IRON_MID);
      hline(bcx - 3, by - 2, 7, IRON_DARK);
      hline(bcx - 4, by - 3, 9, IRON_MID);
      hline(bcx - 3, by - 3, 7, IRON_LIGHT);
      fire(bcx, by - 4, false);
    };
    const torch = (tx: number, ty: number): void => {
      vline(tx, ty, 4, WOOD_SHADOW);
      px(tx, ty, IRON_MID);
      px(tx, ty - 1, Mat.TORCH);
      px(tx, ty - 2, Mat.TORCH);
      px(tx - 1, ty - 3, Mat.TORCH);
    };
    const ladder = (lx: number, ly: number, h: number): void => {
      vline(lx, ly, h, WOOD_SHADOW);
      vline(lx + 4, ly, h, WOOD_SHADOW);
      vline(lx + 1, ly, h, WOOD_LIGHT);
      vline(lx + 5, ly, h, WOOD_LIGHT);
      for (let ry = ly + 2; ry < ly + h - 1; ry += 3) {
        hline(lx + 1, ry, 4, WOOD_MID);
        hline(lx + 1, ry - 1, 4, WOOD_LIGHT);
      }
    };
    return { px, rect: prect, hline, vline, line, brickRect, plankRect, fire, brazier, torch, ladder };
  };

    // Clear a 65 x 52 above-ground envelope before stamping the sprite (1 px = 1 cell).
    rect(cx - 32, sy - 52, 65, 52, Mat.AIR);

    if (kind === 0) {
      // 0: Ruined Stone Watchtower (atlas 64x56 sprite, local origin x0=17, y0=6, base y=51)
      anchorFoundation(cx - 17, cx + 16, sy, Mat.GRANITE, Mat.BASALT);
      const p = makePen(cx - 32, sy - 51);
      const xo = 17;
      const yo = 6;

      // Dark recessed interior wall
      p.brickRect(xo + 5, yo + 7, 20, 38, VOID_WALL, STONE_MID, STONE_SHADOW, STONE_DARK, 5, 3);

      // Left & right weathered granite walls
      p.brickRect(xo, yo + 5, 7, 40, STONE_MID, STONE_LIGHT, STONE_SHADOW, MORTAR, 4, 3);
      p.brickRect(xo + 23, yo + 5, 7, 40, STONE_MID, STONE_LIGHT, STONE_SHADOW, MORTAR, 4, 3);

      // Cutaway jagged stone edges
      p.rect(xo + 5, yo + 16, 4, 14, Mat.AIR);
      p.rect(xo + 21, yo + 10, 4, 12, Mat.AIR);
      p.rect(xo + 7, yo + 34, 6, 11, Mat.AIR);
      p.rect(xo + 19, yo + 36, 5, 9, Mat.AIR);

      // Crumbled battlements at top
      p.brickRect(xo - 1, yo, 6, 6, STONE_MID, STONE_HI, STONE_SHADOW, MORTAR, 4, 3);
      p.brickRect(xo + 8, yo + 1, 5, 5, STONE_MID, STONE_HI, STONE_SHADOW, MORTAR, 4, 3);
      p.brickRect(xo + 16, yo + 2, 4, 4, STONE_SHADOW, STONE_MID, STONE_DARK, MORTAR, 4, 3);
      p.brickRect(xo + 24, yo, 7, 6, STONE_MID, STONE_HI, STONE_SHADOW, MORTAR, 4, 3);
      p.hline(xo - 1, yo, 6, STONE_HI);
      p.hline(xo + 8, yo + 1, 5, STONE_HI);
      p.hline(xo + 24, yo, 7, STONE_HI);

      // Upper wooden floor platform
      p.rect(xo + 6, yo + 16, 18, 2, WOOD_MID);
      p.hline(xo + 6, yo + 16, 18, WOOD_LIGHT);
      p.hline(xo + 6, yo + 18, 18, WOOD_DARK);

      // Lower wooden floor platform (cutaway gap on left for ladder)
      p.rect(xo + 13, yo + 29, 11, 2, WOOD_MID);
      p.hline(xo + 13, yo + 29, 11, WOOD_LIGHT);
      p.hline(xo + 13, yo + 31, 11, WOOD_DARK);

      // Wooden ladder connecting lower & upper platforms
      p.ladder(xo + 8, yo + 18, 22);

      // Glowing orange fire brazier on upper floor
      p.brazier(xo + 18, yo + 15);

      // Base stone foundation & rubble piles
      p.brickRect(xo - 2, yo + 42, 34, 4, STONE_SHADOW, STONE_MID, STONE_DARK, MORTAR, 5, 3);
      p.rect(xo - 5, yo + 44, 4, 2, STONE_MID);
      p.px(xo - 4, yo + 43, STONE_LIGHT);
      p.rect(xo + 31, yo + 43, 4, 3, STONE_MID);
      p.px(xo + 32, yo + 42, STONE_LIGHT);
      p.rect(xo + 35, yo + 45, 2, 1, STONE_SHADOW);
    } else if (kind === 1) {
      // 1: Ancient Lumen Shrine (atlas 64x56 sprite, center cx=32, baseY=51)
      anchorFoundation(cx - 19, cx + 19, sy, Mat.GRANITE, Mat.BASALT);
      const p = makePen(cx - 32, sy - 51);
      const scx = 32;
      const baseY = 51;

      // Stepped stone base
      p.brickRect(scx - 20, baseY - 3, 40, 4, STONE_SHADOW, STONE_MID, STONE_DARK, MORTAR, 5, 3);
      p.brickRect(scx - 16, baseY - 6, 32, 3, STONE_MID, STONE_LIGHT, STONE_SHADOW, MORTAR, 5, 3);
      p.hline(scx - 16, baseY - 6, 32, STONE_LIGHT);

      // Twin symmetrical dark granite pillars
      for (const side of [-1, 1]) {
        const px0 = side === -1 ? scx - 15 : scx + 10;
        p.rect(px0 - 1, baseY - 9, 7, 3, STONE_MID);
        p.hline(px0 - 1, baseY - 9, 7, STONE_LIGHT);
        p.rect(px0 - 1, baseY - 31, 7, 3, STONE_MID);
        p.hline(px0 - 1, baseY - 31, 7, STONE_HI);

        p.rect(px0, baseY - 28, 5, 19, STONE_SHADOW);
        p.vline(px0 + 1, baseY - 28, 19, STONE_MID);
        p.vline(px0 + 2, baseY - 28, 19, STONE_LIGHT);
        p.vline(px0 + 4, baseY - 28, 19, STONE_DARK);
      }

      // Flat stone roof lintel
      p.brickRect(scx - 18, baseY - 36, 36, 5, STONE_MID, STONE_LIGHT, STONE_SHADOW, MORTAR, 6, 3);
      p.hline(scx - 18, baseY - 36, 36, STONE_HI);
      p.hline(scx - 17, baseY - 31, 34, STONE_DARK);

      // Green moss patches on the roof
      const mossTop: ReadonlyArray<readonly [number, number, number]> = [
        [scx - 17, baseY - 37, 8],
        [scx - 6, baseY - 38, 10],
        [scx + 7, baseY - 37, 10],
      ];
      for (const [mx, my, mw] of mossTop) {
        p.rect(mx, my, mw, 2, MOSS_MID);
        p.hline(mx + 1, my, mw - 2, MOSS_LIGHT);
        p.px(mx + 2, my, MOSS_HI);
      }
      // Hanging vines
      p.vline(scx - 12, baseY - 35, 7, MOSS_MID);
      p.px(scx - 12, baseY - 29, MOSS_LIGHT);
      p.vline(scx - 7, baseY - 35, 5, MOSS_DARK);
      p.px(scx - 7, baseY - 31, MOSS_MID);
      p.vline(scx + 8, baseY - 35, 8, MOSS_MID);
      p.px(scx + 8, baseY - 28, MOSS_LIGHT);
      p.vline(scx + 13, baseY - 35, 6, MOSS_DARK);
      // Moss on base corners
      p.rect(scx - 19, baseY - 4, 5, 2, MOSS_MID);
      p.px(scx - 18, baseY - 4, MOSS_LIGHT);
      p.rect(scx + 14, baseY - 4, 5, 2, MOSS_MID);
      p.px(scx + 15, baseY - 4, MOSS_LIGHT);

      // Center stone pedestal / altar
      p.rect(scx - 4, baseY - 8, 8, 2, STONE_MID);
      p.rect(scx - 3, baseY - 12, 6, 4, STONE_SHADOW);
      p.rect(scx - 4, baseY - 13, 8, 1, STONE_HI);

      // Floating glowing cyan-blue faceted crystal
      const cy = baseY - 22;
      // Subtle pixel glow aura dots
      p.px(scx - 5, cy, CYAN_DARK);
      p.px(scx + 5, cy, CYAN_DARK);
      p.px(scx, cy - 7, CYAN_DARK);
      p.px(scx, cy + 7, CYAN_DARK);
      // Crystal silhouette
      p.px(scx, cy - 5, CYAN_LIGHT);
      p.hline(scx - 1, cy - 4, 3, CYAN_LIGHT);
      p.hline(scx - 2, cy - 3, 5, CYAN_MID);
      p.rect(scx - 3, cy - 2, 7, 5, CYAN_MID);
      p.hline(scx - 2, cy + 3, 5, CYAN_DARK);
      p.hline(scx - 1, cy + 4, 3, CYAN_DARK);
      p.px(scx, cy + 5, CYAN_DARK);
      // Crystal bright facets
      p.rect(scx - 1, cy - 2, 2, 4, CYAN_LIGHT);
      p.vline(scx - 1, cy - 2, 3, CYAN_HI);
      p.px(scx, cy - 3, CYAN_HI);
      p.vline(scx + 2, cy - 1, 3, CYAN_DARK);
    } else if (kind === 2) {
      // 2: Desert Sandstone Arch (atlas 64x56 sprite, center cx=32, baseY=51)
      anchorFoundation(cx - 21, cx + 20, sy, Mat.SANDSTONE, Mat.GOLD);
      const p = makePen(cx - 32, sy - 51);
      const scx = 32;
      const baseY = 51;

      // Stepped sandstone base
      p.brickRect(scx - 21, baseY - 4, 42, 5, SAND_MID, SAND_LIGHT, SAND_SHADOW, SAND_DARK, 6, 3);
      p.hline(scx - 21, baseY - 4, 42, SAND_HI);

      // Twin sandstone pillars
      for (const side of [-1, 1]) {
        const px0 = side === -1 ? scx - 17 : scx + 10;
        p.rect(px0 - 1, baseY - 7, 9, 3, SAND_MID);
        p.hline(px0 - 1, baseY - 7, 9, SAND_HI);
        p.brickRect(px0, baseY - 29, 7, 22, SAND_MID, SAND_LIGHT, SAND_SHADOW, SAND_DARK, 4, 3);
        p.rect(px0 - 1, baseY - 32, 9, 3, SAND_LIGHT);
        p.hline(px0 - 1, baseY - 32, 9, SAND_HI);
      }

      // Stepped sandstone arch / lintel
      p.brickRect(scx - 19, baseY - 36, 38, 4, SAND_MID, SAND_LIGHT, SAND_SHADOW, SAND_DARK, 6, 3);
      p.brickRect(scx - 13, baseY - 40, 26, 4, SAND_MID, SAND_LIGHT, SAND_SHADOW, SAND_DARK, 5, 3);

      // Inner arch corner corbels
      p.rect(scx - 10, baseY - 32, 3, 3, SAND_SHADOW);
      p.rect(scx + 7, baseY - 32, 3, 3, SAND_SHADOW);

      // Bright gold trim blocks along the top & stepped shoulders
      p.rect(scx - 13, baseY - 42, 26, 2, GOLD_MID);
      p.hline(scx - 13, baseY - 42, 26, GOLD_LIGHT);
      p.hline(scx - 10, baseY - 42, 8, GOLD_HI);
      p.rect(scx - 19, baseY - 38, 6, 2, GOLD_MID);
      p.hline(scx - 19, baseY - 38, 6, GOLD_LIGHT);
      p.rect(scx + 13, baseY - 38, 6, 2, GOLD_MID);
      p.hline(scx + 13, baseY - 38, 6, GOLD_LIGHT);

      // Gold trim along inner arch underside
      p.hline(scx - 10, baseY - 33, 20, GOLD_MID);
      p.hline(scx - 9, baseY - 33, 18, GOLD_LIGHT);

      // Small glowing ember brazier centered at the base
      p.brazier(scx, baseY - 5);
    } else if (kind === 3) {
      // 3: Abandoned Timber Outpost (atlas 64x56 sprite, local origin x0=11, baseY=51)
      anchorFoundation(cx - 21, cx + 20, sy, Mat.GRANITE, Mat.BASALT);
      const p = makePen(cx - 32, sy - 51);
      const xo = 11;
      const baseY = 51;

      // Gray cobblestone foundation
      p.brickRect(xo, baseY - 5, 42, 6, STONE_MID, STONE_LIGHT, STONE_SHADOW, MORTAR, 5, 3);
      p.hline(xo, baseY - 5, 42, STONE_HI);

      // Left enclosed dark hardwood cabin wall
      p.plankRect(xo + 2, baseY - 24, 20, 19, WOOD_MID, WOOD_LIGHT, WOOD_SHADOW, WOOD_DARK, 3);

      // Open dark doorway on the left
      p.rect(xo + 6, baseY - 19, 8, 14, Mat.AIR);
      p.vline(xo + 5, baseY - 20, 15, WOOD_DARK);
      p.vline(xo + 14, baseY - 20, 15, WOOD_DARK);
      p.hline(xo + 5, baseY - 20, 10, WOOD_LIGHT);

      // Right open shelter interior (recessed back plank wall + window)
      p.plankRect(xo + 22, baseY - 24, 17, 19, WOOD_SHADOW, WOOD_MID, WOOD_DARK, WOOD_DARK, 3);
      p.rect(xo + 25, baseY - 20, 7, 6, Mat.AIR);
      p.hline(xo + 25, baseY - 20, 7, WOOD_DARK);
      p.hline(xo + 25, baseY - 14, 7, WOOD_MID);

      // Support wooden posts
      p.rect(xo + 21, baseY - 24, 2, 19, WOOD_LIGHT);
      p.rect(xo + 38, baseY - 24, 2, 19, WOOD_LIGHT);
      p.vline(xo + 22, baseY - 24, 19, WOOD_DARK);
      p.vline(xo + 39, baseY - 24, 19, WOOD_DARK);

      // Pitched light-brown softwood shingled roof
      for (let i = 0; i < 12; i++) {
        const ry = baseY - 35 + i;
        const lx = xo + 11 - i;
        const rw = 24 + i * 2;
        p.hline(lx, ry, rw, (i % 2 === 0) ? SOFT_MID : SOFT_LIGHT);
        for (let sx = lx + (i % 3); sx < lx + rw - 1; sx += 3) {
          p.px(sx, ry, SOFT_DARK);
        }
        p.px(lx, ry, SOFT_HI);
        p.px(lx + rw - 1, ry, SOFT_DARK);
      }
      // Roof ridge cap
      p.hline(xo + 11, baseY - 36, 24, SOFT_HI);

      // Small flickering campfire inside on the right
      const fcx = xo + 31;
      p.hline(fcx - 3, baseY - 6, 7, STONE_SHADOW);
      p.px(fcx - 2, baseY - 6, STONE_LIGHT);
      p.px(fcx + 2, baseY - 6, STONE_LIGHT);
      p.hline(fcx - 2, baseY - 7, 5, WOOD_DARK);
      p.fire(fcx, baseY - 8, false);
    } else if (kind === 4) {
      // 4: Medieval Guard Tower (atlas 64x56 sprite, local origin x0=18, baseY=52)
      anchorFoundation(cx - 14, cx + 14, sy, Mat.GRANITE, Mat.BASALT);
      const p = makePen(cx - 32, sy - 52);
      const xo = 18;
      const baseY = 52;

      // Flagpole & fluttering red pennant at top
      p.vline(xo + 13, 3, 12, WOOD_LIGHT);
      p.px(xo + 13, 2, GOLD_LIGHT);
      p.rect(xo + 14, 4, 6, 3, RED_MID);
      p.hline(xo + 14, 4, 6, RED_LIGHT);
      p.rect(xo + 20, 4, 4, 2, RED_MID);
      p.px(xo + 24, 5, RED_DARK);

      // Right cutaway interior
      p.brickRect(xo + 14, 15, 11, 36, VOID_WALL, STONE_MID, STONE_SHADOW, STONE_DARK, 4, 3);

      // Left solid stone tower wall
      p.brickRect(xo + 2, 14, 12, 37, STONE_MID, STONE_LIGHT, STONE_SHADOW, MORTAR, 4, 3);
      // Right outer pillar wall
      p.brickRect(xo + 24, 14, 4, 37, STONE_MID, STONE_LIGHT, STONE_SHADOW, MORTAR, 4, 3);

      // Intact battlements at top
      p.brickRect(xo, 10, 29, 5, STONE_MID, STONE_LIGHT, STONE_SHADOW, MORTAR, 4, 3);
      // Merlon notches
      p.rect(xo + 5, 10, 4, 2, Mat.AIR);
      p.rect(xo + 13, 10, 4, 2, Mat.AIR);
      p.rect(xo + 21, 10, 4, 2, Mat.AIR);
      p.hline(xo, 10, 5, STONE_HI);
      p.hline(xo + 9, 10, 4, STONE_HI);
      p.hline(xo + 17, 10, 4, STONE_HI);
      p.hline(xo + 25, 10, 4, STONE_HI);

      // Arrow-slit windows on left wall
      for (const wy of [20, 31]) {
        p.rect(xo + 6, wy, 3, 5, Mat.AIR);
        p.hline(xo + 6, wy - 1, 3, STONE_DARK);
        p.hline(xo + 6, wy + 5, 3, STONE_HI);
      }

      // Arched wooden door at bottom-left
      p.rect(xo + 5, baseY - 10, 6, 9, WOOD_MID);
      p.hline(xo + 6, baseY - 11, 4, WOOD_MID);
      p.vline(xo + 7, baseY - 10, 9, WOOD_DARK);
      p.vline(xo + 9, baseY - 10, 9, WOOD_DARK);
      p.px(xo + 9, baseY - 6, IRON_LIGHT); // handle

      // Cutaway wooden floors & ladders
      p.rect(xo + 14, 26, 10, 2, WOOD_LIGHT);
      p.hline(xo + 14, 28, 10, WOOD_DARK);
      p.rect(xo + 14, 39, 10, 2, WOOD_LIGHT);
      p.hline(xo + 14, 41, 10, WOOD_DARK);

      p.ladder(xo + 18, 28, 11);
      p.ladder(xo + 18, 41, 10);

      // Glowing fire brazier on upper cutaway floor
      p.brazier(xo + 19, 25);

      // Base stone plinth
      p.hline(xo + 1, baseY - 1, 28, STONE_SHADOW);
      p.hline(xo + 1, baseY, 28, STONE_DARK);
    } else if (kind === 5) {
      // 5: Stone Castle (atlas 64x56 sprite, center cx=32, baseY=51)
      anchorFoundation(cx - 27, cx + 27, sy, Mat.GRANITE, Mat.BASALT);
      const p = makePen(cx - 32, sy - 51);
      const scx = 32;
      const baseY = 51;

      // Taller central keep
      p.brickRect(scx - 10, 12, 20, 22, STONE_SHADOW, STONE_MID, STONE_DARK, MORTAR, 5, 3);
      // Keep battlements
      p.rect(scx - 11, 9, 22, 4, STONE_MID);
      p.rect(scx - 7, 9, 3, 2, Mat.AIR);
      p.rect(scx - 1, 9, 3, 2, Mat.AIR);
      p.rect(scx + 5, 9, 3, 2, Mat.AIR);
      // Keep windows
      p.rect(scx - 5, 16, 2, 4, Mat.AIR);
      p.rect(scx + 3, 16, 2, 4, Mat.AIR);

      // Outer side battlement walls
      p.brickRect(scx - 28, 28, 56, 23, STONE_MID, STONE_LIGHT, STONE_SHADOW, MORTAR, 5, 3);
      p.rect(scx - 28, 25, 8, 3, STONE_MID);
      p.rect(scx - 25, 25, 2, 2, Mat.AIR);
      p.rect(scx + 20, 25, 8, 3, STONE_MID);
      p.rect(scx + 23, 25, 2, 2, Mat.AIR);

      // Twin flanking towers
      for (const side of [-1, 1]) {
        const tx = side === -1 ? scx - 21 : scx + 10;
        p.brickRect(tx, 18, 11, 33, STONE_MID, STONE_LIGHT, STONE_SHADOW, MORTAR, 4, 3);
        // Tower battlements
        p.rect(tx - 1, 15, 13, 4, STONE_LIGHT);
        p.rect(tx + 2, 15, 2, 2, Mat.AIR);
        p.rect(tx + 7, 15, 2, 2, Mat.AIR);
        // Red-and-gold hanging banner
        const bx = tx + 3;
        p.hline(bx - 1, 22, 7, GOLD_LIGHT);
        p.rect(bx, 23, 5, 8, RED_MID);
        p.vline(bx, 23, 8, GOLD_MID);
        p.vline(bx + 4, 23, 8, GOLD_MID);
        p.rect(bx + 1, 23, 3, 7, RED_LIGHT);
        // Swallowtail notch
        p.px(bx + 2, 30, STONE_MID);
        // Arrow slit
        p.rect(tx + 5, 35, 1, 4, Mat.AIR);
      }

      // Central gatehouse parapet
      p.brickRect(scx - 10, 25, 20, 26, STONE_MID, STONE_HI, STONE_SHADOW, MORTAR, 5, 3);
      p.hline(scx - 10, 25, 20, STONE_HI);

      // Arched dark gateway with iron portcullis
      p.rect(scx - 6, 35, 12, 14, Mat.AIR);
      p.hline(scx - 5, 34, 10, Mat.AIR);
      p.hline(scx - 3, 33, 6, Mat.AIR);
      // Portcullis iron grate (upper half)
      for (let gx = scx - 4; gx <= scx + 4; gx += 2) {
        p.vline(gx, 34, 7, IRON_LIGHT);
      }
      p.hline(scx - 5, 36, 10, IRON_MID);
      p.hline(scx - 5, 39, 10, IRON_MID);

      // Stone steps leading up to gate
      p.rect(scx - 8, baseY - 2, 16, 3, STONE_LIGHT);
      p.hline(scx - 8, baseY - 2, 16, STONE_HI);
      p.rect(scx - 7, baseY - 4, 14, 2, STONE_MID);
      p.hline(scx - 7, baseY - 4, 14, STONE_LIGHT);

      // Two lit wall torches flanking the gateway
      p.torch(scx - 8, 39);
      p.torch(scx + 8, 39);
    } else if (kind === 6) {
      // 6: Big Striped Tent (atlas 64x56 sprite, center cx=32, baseY=51)
      anchorFoundation(cx - 19, cx + 19, sy, Mat.HARDWOOD, Mat.SOFTWOOD);
      const p = makePen(cx - 32, sy - 51);
      const scx = 32;
      const baseY = 51;

      // Center wooden pole & top red flag
      p.vline(scx, 7, 12, WOOD_LIGHT);
      p.px(scx, 6, GOLD_LIGHT);
      p.rect(scx + 1, 7, 7, 3, RED_MID);
      p.hline(scx + 1, 7, 7, RED_LIGHT);
      p.rect(scx + 8, 7, 4, 2, RED_MID);

      // Side pennants & guy ropes
      p.line(scx - 18, 25, scx - 28, baseY, ROPE_MID);
      p.line(scx + 18, 25, scx + 28, baseY, ROPE_MID);
      p.px(scx - 28, baseY, ROPE_DARK);
      p.px(scx + 28, baseY, ROPE_DARK);

      // Tent dark interior & wooden floor
      p.rect(scx - 14, 30, 28, 20, Mat.AIR);
      p.plankRect(scx - 14, baseY - 3, 28, 4, WOOD_MID, WOOD_LIGHT, WOOD_SHADOW, WOOD_DARK, 2);

      // Interior wooden table with glowing lantern (left-center)
      p.rect(scx - 9, baseY - 8, 8, 2, WOOD_LIGHT);
      p.vline(scx - 8, baseY - 6, 4, WOOD_SHADOW);
      p.vline(scx - 3, baseY - 6, 4, WOOD_SHADOW);
      // Glowing lantern
      p.rect(scx - 6, baseY - 12, 3, 4, IRON_MID);
      p.rect(scx - 5, baseY - 11, 1, 2, Mat.EMBER);
      p.px(scx - 5, baseY - 13, IRON_LIGHT);

      // Interior iron-bound treasure chest (right-center)
      p.rect(scx + 3, baseY - 9, 9, 6, WOOD_MID);
      p.hline(scx + 3, baseY - 9, 9, IRON_LIGHT);
      p.hline(scx + 3, baseY - 6, 9, IRON_MID);
      p.vline(scx + 3, baseY - 9, 6, IRON_MID);
      p.vline(scx + 11, baseY - 9, 6, IRON_MID);
      p.px(scx + 7, baseY - 7, GOLD_LIGHT); // lock

      // Striped tent walls (alternating red & cream fabric)
      for (let y = 26; y <= baseY; y++) {
        const spread = Math.floor((y - 26) * 0.16);
        const leftEdge = scx - 18 - spread;
        const rightEdge = scx + 18 + spread;
        for (let x = leftEdge; x <= rightEdge; x++) {
          // Parted front flaps opening
          const openW = Math.min(11, Math.floor((y - 25) * 0.55));
          if (x > scx - openW && x < scx + openW) continue;
          const stripe = Math.floor((x - leftEdge) / 5) % 2;
          p.px(x, y, stripe === 0 ? RED_MID : CREAM_MID);
        }
      }

      // Parted curtain tie-back highlights
      p.line(scx - 3, 27, scx - 11, 44, CREAM_LIGHT);
      p.line(scx + 3, 27, scx + 11, 44, CREAM_LIGHT);

      // Conical striped pavilion roof canopy
      for (let i = 0; i < 13; i++) {
        const ry = 14 + i;
        const hw = Math.floor(2 + i * 1.5);
        for (let x = scx - hw; x <= scx + hw; x++) {
          const rel = Math.floor(((x - (scx - hw)) / Math.max(1, hw * 2)) * 7);
          const isRed = rel % 2 === 0;
          const c = isRed
            ? (i < 4 ? RED_LIGHT : RED_MID)
            : (i < 4 ? CREAM_LIGHT : CREAM_MID);
          p.px(x, ry, c);
        }
      }
      // Scalloped roof trim
      for (let x = scx - 20; x <= scx + 20; x += 4) {
        p.hline(x, 27, 3, RED_DARK);
        p.px(x + 1, 28, CREAM_SHADOW);
      }
    } else {
      // 7: Wooden Gallows / Frontier Outpost (atlas 64x56 sprite, baseY=51, platY=34)
      anchorFoundation(cx - 15, cx + 15, sy, Mat.GRANITE, Mat.BASALT);
      const p = makePen(cx - 32, sy - 51);
      const baseY = 51;
      const platY = 34;

      // Cross-braced wooden support legs under platform
      const legXs = [21, 33, 45, 53];
      for (const lx of legXs) {
        p.rect(lx, platY + 3, 3, baseY - (platY + 2), WOOD_SHADOW);
        p.vline(lx, platY + 3, baseY - (platY + 2), WOOD_LIGHT);
        p.vline(lx + 2, platY + 3, baseY - (platY + 2), WOOD_DARK);
      }
      // Diagonal X-braces between legs
      p.line(23, platY + 4, 33, baseY - 1, WOOD_MID);
      p.line(33, platY + 4, 23, baseY - 1, WOOD_SHADOW);
      p.line(35, platY + 4, 45, baseY - 1, WOOD_MID);
      p.line(45, platY + 4, 35, baseY - 1, WOOD_SHADOW);
      p.line(47, platY + 4, 53, baseY - 1, WOOD_MID);

      // Back wooden railing
      p.hline(20, platY - 7, 36, WOOD_LIGHT);
      p.hline(20, platY - 6, 36, WOOD_DARK);
      for (let rx = 21; rx <= 54; rx += 5) {
        p.rect(rx, platY - 6, 2, 6, WOOD_MID);
      }

      // Raised hardwood platform deck
      p.plankRect(19, platY, 38, 4, WOOD_MID, WOOD_LIGHT, WOOD_SHADOW, WOOD_DARK, 2);
      p.hline(19, platY, 38, SOFT_LIGHT);

      // Recessed trapdoor in the center floor
      p.rect(34, platY + 1, 9, 2, WOOD_DARK);
      p.hline(35, platY + 1, 7, WOOD_SHADOW);

      // Metal release lever on the right
      p.rect(48, platY - 2, 5, 2, IRON_MID);
      p.hline(49, platY - 2, 3, IRON_LIGHT);
      p.line(50, platY - 2, 47, platY - 7, IRON_LIGHT);
      p.px(47, platY - 7, WOOD_LIGHT);

      // Wooden staircase with handrail on the left
      for (let s = 0; s < 6; s++) {
        const sx = 17 - s * 2;
        const sy2 = platY + 2 + s * 3;
        p.rect(sx, sy2, 6, 2, WOOD_LIGHT);
        p.hline(sx, sy2 + 1, 6, WOOD_DARK);
      }
      // Stair stringers & handrail
      p.line(19, platY + 1, 7, baseY, WOOD_SHADOW);
      p.line(23, platY + 3, 12, baseY, WOOD_DARK);
      p.line(19, platY - 6, 7, baseY - 7, WOOD_LIGHT);
      p.vline(7, baseY - 7, 7, WOOD_MID);
      p.vline(13, baseY - 12, 6, WOOD_MID);

      // Sturdy wooden gallows crossbeam frame
      p.rect(28, 12, 3, platY - 12, WOOD_MID);
      p.vline(28, 12, platY - 12, WOOD_LIGHT);
      p.vline(30, 12, platY - 12, WOOD_DARK);

      p.rect(45, 12, 3, platY - 12, WOOD_MID);
      p.vline(45, 12, platY - 12, WOOD_LIGHT);
      p.vline(47, 12, platY - 12, WOOD_DARK);

      // Top crossbeam
      p.rect(26, 10, 24, 3, WOOD_MID);
      p.hline(26, 10, 24, WOOD_LIGHT);
      p.hline(26, 12, 24, WOOD_DARK);

      // Corner angle braces
      p.line(31, 16, 34, 13, WOOD_SHADOW);
      p.line(44, 16, 41, 13, WOOD_SHADOW);

      // Knotted rope noose hanging in the center
      const nx = 38;
      p.rect(nx - 1, 10, 3, 3, ROPE_LIGHT);
      p.vline(nx, 13, 6, ROPE_MID);
      p.rect(nx - 1, 18, 3, 2, ROPE_LIGHT);
      p.px(nx - 1, 20, ROPE_MID);
      p.px(nx + 1, 20, ROPE_MID);
      p.vline(nx - 2, 21, 3, ROPE_LIGHT);
      p.vline(nx + 2, 21, 3, ROPE_MID);
      p.hline(nx - 1, 24, 3, ROPE_MID);
    }
    if (kind === 8) {
      // 8: Monumental Grand Citadel (~240w x 140h) with solid non-blocking back-walls & non-burning torches
      for (let wy = sy - 145; wy <= sy - 1; wy++) {
        for (let wx = cx - 124; wx <= cx + 124; wx++) {
          put(wx, wy, Mat.AIR);
        }
      }
      anchorFoundation(cx - 118, cx + 118, sy, Mat.GRANITE, Mat.BASALT);

      const cRect = (rx: number, ry: number, rw: number, rh: number, mat: Mat, temp = 20): void => {
        for (let dy = 0; dy < rh; dy++) {
          for (let dx = 0; dx < rw; dx++) {
            put(rx + dx, ry + dy, mat, temp);
          }
        }
      };
      const cBrick = (rx: number, ry: number, rw: number, rh: number, m1: Mat, m2: Mat, bw = 6, bh = 3): void => {
        for (let dy = 0; dy < rh; dy++) {
          const isH = dy % bh === bh - 1;
          const off = (Math.floor(dy / bh) & 1) * (bw >> 1);
          for (let dx = 0; dx < rw; dx++) {
            put(rx + dx, ry + dy, isH || (dx + off) % bw === bw - 1 ? m2 : m1);
          }
        }
      };

      // 1. Underground Crypt / Dungeon beneath the Keep (lined with solid WALL_STONE backwall!)
      cBrick(cx - 44, sy + 2, 89, 24, Mat.BASALT, Mat.GRANITE, 6, 3);
      cRect(cx - 40, sy + 5, 81, 17, Mat.WALL_STONE);
      cRect(cx - 40, sy + 22, 81, 2, Mat.GRANITE);
      for (let px = cx - 30; px <= cx + 30; px += 15) {
        cRect(px, sy + 5, 3, 17, Mat.GRANITE);
        // Arched vault ribs
        cRect(px - 2, sy + 5, 7, 2, Mat.SANDSTONE);
        put(px + 1, sy + 11, Mat.IRON);
        put(px + 1, sy + 10, Mat.TORCH, 24);
        put(px + 1, sy + 9, Mat.TORCH, 24);
      }
      // Crypt sarcophagus & treasure
      cRect(cx - 5, sy + 18, 11, 4, Mat.GOLD);
      cRect(cx - 2, sy + 16, 5, 2, Mat.LUMEN_CRYSTAL, 24);

      // 2. Outer Curtain Walls, Battlements & Side Bridge Ramps
      cBrick(cx - 114, sy - 34, 229, 34, Mat.SANDSTONE, Mat.GRANITE, 7, 3);
      cRect(cx - 114, sy - 36, 229, 2, Mat.QUARTZ);
      for (let dx = -114; dx <= 112; dx += 8) {
        cRect(cx + dx, sy - 41, 4, 5, Mat.SANDSTONE);
        cRect(cx + dx, sy - 42, 4, 1, Mat.QUARTZ);
      }
      // Side battlements walkways with wall-mounted torches
      for (const wx of [cx - 94, cx - 82, cx + 80, cx + 92]) {
        cRect(wx, sy - 38, 1, 2, Mat.IRON);
        cRect(wx, sy - 40, 1, 2, Mat.TORCH, 24);
      }

      // 3. Outer Flanking Bastion Towers (4 towers)
      for (const tx of [cx - 116, cx - 72, cx + 56, cx + 100]) {
        const isOuter = tx === cx - 116 || tx === cx + 100;
        const th = isOuter ? 78 : 92;
        cBrick(tx, sy - th, 17, th, Mat.SANDSTONE, Mat.GRANITE, 6, 3);
        cRect(tx - 1, sy - th - 2, 19, 2, Mat.GOLD);
        for (let row = 0; row <= 14; row++) {
          const hw = 10 - Math.floor(row * 0.7);
          cRect(tx + 8 - hw, sy - th - 3 - row, hw * 2 + 1, 1, (row & 1) === 0 ? Mat.COPPER : Mat.GOLD);
        }
        cRect(tx + 8, sy - th - 24, 1, 7, Mat.GOLD);
        cRect(tx + 9, sy - th - 23, 8, 4, Mat.TENT_CLOTH);
        for (const wy of [sy - 26, sy - 48, sy - 66]) {
          if (wy > sy - th + 6) {
            cRect(tx + 6, wy, 5, 9, Mat.GLASS);
            cRect(tx + 7, wy + 2, 3, 5, Mat.LUMEN_CRYSTAL, 24);
          }
        }
      }

      // 4. Grand Central Keep (soaring 4-story citadel, 78w x 106h)
      cBrick(cx - 39, sy - 104, 79, 104, Mat.GRANITE, Mat.SANDSTONE, 7, 4);
      cRect(cx - 41, sy - 107, 83, 3, Mat.GOLD);
      for (let row = 0; row <= 22; row++) {
        const hw = 39 - Math.floor(row * 1.7);
        if (hw >= 0) {
          cRect(cx - hw, sy - 108 - row, hw * 2 + 1, 1, (row & 1) === 0 ? Mat.COPPER : Mat.GOLD);
        }
      }
      cRect(cx, sy - 138, 1, 8, Mat.GOLD);
      cRect(cx + 1, sy - 137, 11, 5, Mat.TENT_CLOTH);
      put(cx, sy - 139, Mat.LUMEN_CRYSTAL, 28);

      // 5. 4-Story Interior Halls with solid WALL_STONE / WALL_WOOD back-walls (NO sky bleed-through!)
      const floors = [0, 24, 48, 72, 96];
      for (let f = 0; f < floors.length - 1; f++) {
        const fy = sy - floors[f];
        const ceilY = sy - floors[f + 1];
        const backMat = f === 0 || f === 3 ? Mat.WALL_STONE : Mat.WALL_WOOD;
        cRect(cx - 33, ceilY + 2, 67, fy - ceilY - 2, backMat);
        // Timber wainscoting along bottom 4 cells of each room
        cRect(cx - 33, fy - 4, 67, 4, Mat.WALL_WOOD);
        // Hardwood floor beam
        cRect(cx - 33, ceilY, 67, 2, Mat.HARDWOOD);
        // Arched stone vault corners
        cRect(cx - 33, ceilY + 2, 4, 3, Mat.SANDSTONE);
        cRect(cx + 30, ceilY + 2, 4, 3, Mat.SANDSTONE);
        // Interior columns
        for (const px of [cx - 24, cx + 22]) {
          cRect(px, ceilY + 2, 3, fy - ceilY - 2, Mat.SANDSTONE);
        }
        // Hanging iron & non-burning TORCH chandeliers
        for (const lx of [cx - 12, cx + 12]) {
          cRect(lx, ceilY + 2, 1, 4, Mat.IRON);
          cRect(lx - 2, ceilY + 6, 5, 1, Mat.GOLD);
          put(lx - 2, ceilY + 5, Mat.TORCH, 24);
          put(lx + 2, ceilY + 5, Mat.TORCH, 24);
          put(lx, ceilY + 5, Mat.TORCH, 24);
        }
        // Interior wooden staircase connecting floors (alternating left/right)
        const stairX = (f & 1) === 0 ? cx + 26 : cx - 32;
        for (let step = 0; step < 12; step++) {
          cRect(stairX + (step >> 1), fy - 2 - step * 2, 5, 2, Mat.SOFTWOOD);
        }
      }

      // Royal Tapestries on 2nd floor
      for (const bx of [cx - 20, cx + 17]) {
        cRect(bx, sy - 44, 4, 14, Mat.TENT_CLOTH);
        cRect(bx + 1, sy - 42, 2, 10, Mat.GOLD);
      }

      // Library / Alchemy shelves on 4th floor
      for (const sx of [cx - 20, cx + 10]) {
        cRect(sx, sy - 86, 11, 14, Mat.SOFTWOOD);
        cRect(sx + 1, sy - 84, 9, 2, Mat.HARDWOOD);
        cRect(sx + 1, sy - 79, 9, 2, Mat.HARDWOOD);
        put(sx + 2, sy - 85, Mat.GLASS);
        put(sx + 5, sy - 85, Mat.LUMEN_CRYSTAL, 24);
        put(sx + 8, sy - 80, Mat.TORCH, 24);
      }

      // Ground-floor Grand Throne Room
      cRect(cx - 4, sy - 8, 9, 8, Mat.GOLD);
      cRect(cx - 2, sy - 11, 5, 3, Mat.LUMEN_CRYSTAL, 26);
      cRect(cx - 18, sy - 4, 6, 4, Mat.GOLD);
      cRect(cx + 13, sy - 4, 6, 4, Mat.GOLD);

      // 3rd-floor Grand Stained-Glass Rose Window
      cRect(cx - 7, sy - 68, 15, 15, Mat.GLASS);
      cRect(cx - 4, sy - 65, 9, 9, Mat.QUARTZ);
      cRect(cx - 2, sy - 63, 5, 5, Mat.LUMEN_CRYSTAL, 26);

      // 6. Grand Gatehouse & Portcullis (with WALL_STONE arch behind)
      cRect(cx - 10, sy - 18, 21, 18, Mat.WALL_STONE);
      cRect(cx - 12, sy - 20, 25, 2, Mat.IRON);
      for (let dx = -8; dx <= 8; dx += 2) {
        cRect(cx + dx, sy - 18, 1, 6, Mat.IRON);
      }
      for (const bx of [cx - 16, cx + 14]) {
        cRect(bx, sy - 3, 3, 3, Mat.IRON);
        cRect(bx, sy - 6, 3, 3, Mat.TORCH, 24);
      }
    }
}

export function generateChunk(
  seed: number,
  cx: number,
  cy: number,
  config?: Partial<WorldGenConfig>
): Uint32Array {
  const terrainScale = config?.terrainScale ?? 1.0;
  const caveDensity = config?.caveDensity ?? 1.0;
  const asteroidDensity = config?.asteroidDensity ?? 1.0;
  const foliageDensity = config?.foliageDensity ?? 1.0;
  const oreRichness = config?.oreRichness ?? 1.0;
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
  // FIXED PIXEL-ART STRUCTURES (sparse across surface)
  // ---------------------------------------------------------------------------
  // 1. OUTER SPACE (wy < Y_SPACE) & EXOSPHERE TRANSITION
  // ---------------------------------------------------------------------------
  // FIXED PIXEL-ART STRUCTURES (sparse across surface)
  // ---------------------------------------------------------------------------
  if (y0 < Y_SPACE + 64) {
    const bodies = asteroidDensity <= 0.01 ? [] : collectSpaceBodies(seed, x0, y0, x1, y1);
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
  // FIXED PIXEL-ART STRUCTURES (sparse across surface)
  // ---------------------------------------------------------------------------
  // 2. TROPOSPHERE CLOUD BANKS (Y_EXOSPHERE .. -220)
  // ---------------------------------------------------------------------------
  // FIXED PIXEL-ART STRUCTURES (sparse across surface)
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
    const sy = computeSurfaceYFromContext(ctx, wx, w, terrainScale);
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
  // FIXED PIXEL-ART STRUCTURES (sparse across surface)
  // ---------------------------------------------------------------------------
  // 3, 4, 5. SURFACE, SUBTERRANEAN CAVES, AND MANTLE / DEEP CORE
  // ---------------------------------------------------------------------------
  // FIXED PIXEL-ART STRUCTURES (sparse across surface)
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
          cells[rowOff | lx] = makeCell(Mat.WATER, wx, wy, 20);
          continue;
        }
        // Meadow natural ponds & streams (strictly outside spawn clearing)
        if (biome === 'meadow' && Math.abs(wx) > 40 && sy > Y_SEA_LEVEL - 6 && wy >= Y_SEA_LEVEL - 6) {
          cells[rowOff | lx] = makeCell(Mat.WATER, wx, wy, 20);
          continue;
        }
        // Canyon desert oasis pools
        if (biome === 'canyon_desert' && sy > Y_SEA_LEVEL - 4 && wy >= Y_SEA_LEVEL - 4) {
          cells[rowOff | lx] = makeCell(Mat.WATER, wx, wy, 22);
          continue;
        }
        // Alpine glacier frozen tarns inside bowls (flat water surface, ice cap on top)
        if (biome === 'alpine_glacier' && glacierTops !== null && wy >= glacierTops[lx]) {
          const isIceCap = glacierTops[lx] < -95 && wy < glacierTops[lx] + GLACIER_ICE_CAP;
          cells[rowOff | lx] = makeCell(isIceCap ? Mat.ICE : Mat.WATER, wx, wy, isIceCap ? -14 : 20);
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
    if (mat !== Mat.BEDROCK && oreRichness > 0.01 && ctx.ore.noise2D(wx * 0.06, wy * 0.06) > 0.75 - (oreRichness - 1.0) * 0.15) {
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
              cells[rowOff | lx] = makeCell(Mat.WATER, wx, wy, 20);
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
          if (sy < -95 && depth < 7) {
            mat = Mat.SNOW;
            tempOverride = -6;
          } else if (sy < -95 && depth < 12 && (hash2D(wx, wy, seed) & 3) === 0) {
            mat = Mat.ICE;
            tempOverride = -10;
          } else {
            mat = Mat.GRANITE;
            if (sy < -10) tempOverride = 1;
          }
        } else if (biome === 'aurora') {
          const ah = hash2D(wx, wy, seed ^ 0xa040);
          if (depth < 3) {
            if (depth === 0 && (ah & 63) === 0) {
              mat = Mat.LUMEN_CRYSTAL;
            } else if (depth <= 1 && (ah & 31) === 1) {
              mat = Mat.GLOWING_MOSS;
            } else if (sy < -55) {
              mat = Mat.SNOW;
              tempOverride = -4;
            } else {
              mat = depth === 0 ? Mat.GRASS : Mat.TOPSOIL;
              tempOverride = 2;
            }
          } else if (depth < 11) {
            if ((ah & 63) === 2) {
              mat = Mat.LUMEN_CRYSTAL;
            } else if ((ah & 31) === 3) {
              mat = Mat.GLOWING_MOSS;
            } else {
              mat = Mat.TOPSOIL;
              tempOverride = 2;
            }
          } else {
            mat = Mat.GRANITE;
            tempOverride = 2;
          }
        } else if (biome === 'snowy_taiga') {
          if (depth < 3) {
            mat = Mat.SNOW;
            tempOverride = -5;
          } else if (depth < 9) {
            mat = (hash2D(wx, wy, seed ^ 0x7a16a) & 7) === 0 ? Mat.GRAVEL : Mat.TOPSOIL;
            tempOverride = 1;
          } else {
            mat = Mat.GRANITE;
            tempOverride = 2;
          }
        } else if (biome === 'cherry') {
          if (depth === 0) {
            mat = (hash2D(wx, wy, seed ^ 0xc4e4) & 3) === 0 ? Mat.CHERRY_LEAVES : Mat.GRASS;
          } else if (depth < 6) {
            mat = Mat.TOPSOIL;
          }
        } else if (biome === 'autumn_woods') {
          if (depth === 0) {
            mat = (hash2D(wx, wy, seed ^ 0xa070) & 3) === 0 ? Mat.AUTUMN_LEAVES : Mat.GRASS;
          } else if (depth < 6) {
            mat = Mat.TOPSOIL;
          }
        } else if (biome === 'swamp') {
          if (depth === 0) {
            const sh = hash2D(wx, wy, seed ^ 0x5a30);
            mat = (sh & 7) === 0 ? Mat.GLOWING_MOSS : (sh & 1) === 0 ? Mat.MUD : Mat.GRASS;
          } else if (depth < 8) {
            mat = Mat.MUD;
          }
        } else if (biome === 'bamboo_forest' || biome === 'redwood_highlands') {
          if (depth === 0) {
            mat = Mat.GRASS;
          } else if (depth < 6) {
            mat = Mat.TOPSOIL;
          }
        } else if (biome === 'barren') {
          const bh = hash2D(wx, wy, seed ^ 0xba44);
          tempOverride = 28;
          if (depth < 2) {
            mat = (bh & 3) === 0 ? Mat.ASH : Mat.GRAVEL;
          } else if (depth < 7) {
            mat = (bh & 3) === 0 ? Mat.GRAVEL : Mat.BASALT;
          } else {
            mat = Mat.BASALT;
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
  // FIXED PIXEL-ART STRUCTURES (sparse across surface)
  // ---------------------------------------------------------------------------
  // GIANT QUARTZ GEODES IN DEEP CORE (seamless across chunk boundaries)
  // ---------------------------------------------------------------------------
  // FIXED PIXEL-ART STRUCTURES (sparse across surface)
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
  // FIXED PIXEL-ART STRUCTURES (sparse across surface)
  // ---------------------------------------------------------------------------
  // CROSS-CHUNK SURFACE FLORA, TREES, BOULDERS, LOGS, KELP, PILLARS, & VENTS
  // ---------------------------------------------------------------------------
  // FIXED PIXEL-ART STRUCTURES (sparse across surface)
  // ---------------------------------------------------------------------------
  if (y1 >= minSurfY - 116 && y0 <= maxSurfY + 24) {
    // 1. Wildflowers, forest mossy patches & aurora surface tufts (strictly exclude Spawn Campsite glade wx = -28..+28)
    if (foliageDensity > 0) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = x0 + lx;
        if (wx >= -28 && wx <= 28) continue;
        const sy = surfYs[lx];
        const biome = surfBiomes[lx];
        if ((biome === 'meadow' || biome === 'forest') && sy <= Y_SEA_LEVEL - 6) {
          const fh = hashInt(wx, seed ^ 0xf10e12);
          const chance = (biome === 'meadow' ? 0.07 : 0.025) * foliageDensity;
          if ((fh & 0xffff) / 65536 < chance) {
            stampCell(cells, x0, y0, wx, sy - 1, Mat.WILDFLOWER, undefined, true);
            if (((fh >>> 16) & 3) === 0) {
              stampCell(cells, x0, y0, wx, sy - 2, Mat.WILDFLOWER, undefined, true);
            }
          } else if (biome === 'forest' && (fh & 255) === 0) {
            // Subtle luminous mossy ground tufts on ancient forest floor
            stampCell(cells, x0, y0, wx, sy - 1, Mat.GLOWING_MOSS, undefined, true);
          }
        } else if (biome === 'aurora' && sy <= Y_SEA_LEVEL - 4) {
          const fh = hashInt(wx, seed ^ 0xa04012);
          if ((fh & 0xffff) / 65536 < 0.02 * foliageDensity) {
            const mat = (fh & 3) === 0 ? Mat.LUMEN_CRYSTAL : Mat.GLOWING_MOSS;
            stampCell(cells, x0, y0, wx, sy - 1, mat, undefined, true);
          }
        } else if (sy <= Y_SEA_LEVEL - 4) {
          // Rich biome ground cover: ferns, petals, leaf litter, grass blades, dry scrub, ash piles
          const fh = hashInt(wx, seed ^ 0xc0fe12);
          const r = (fh & 0xffff) / 65536;
          const tall = ((fh >>> 16) & 3) === 0;
          if (biome === 'cherry' && r < 0.10 * foliageDensity) {
            stampCell(cells, x0, y0, wx, sy - 1, Mat.CHERRY_LEAVES, undefined, true);
          } else if (biome === 'autumn_woods' && r < 0.12 * foliageDensity) {
            stampCell(cells, x0, y0, wx, sy - 1, Mat.AUTUMN_LEAVES, undefined, true);
            if (tall) stampCell(cells, x0, y0, wx, sy - 2, Mat.AUTUMN_LEAVES, undefined, true);
          } else if ((biome === 'bamboo_forest' || biome === 'redwood_highlands') && r < 0.14 * foliageDensity) {
            // Fern fronds
            stampCell(cells, x0, y0, wx, sy - 1, Mat.LEAVES, undefined, true);
            if (tall) stampCell(cells, x0 , y0, wx + 1, sy - 2, Mat.LEAVES, undefined, true);
          } else if (biome === 'swamp' && r < 0.10 * foliageDensity) {
            stampCell(cells, x0, y0, wx, sy - 1, tall ? Mat.GLOWING_MOSS : Mat.VINE, undefined, true);
          } else if (biome === 'canyon_desert' && r < 0.025 * foliageDensity) {
            // Dry desert scrub
            stampCell(cells, x0, y0, wx, sy - 1, Mat.SOFTWOOD, undefined, true);
            stampCell(cells, x0, y0, wx + 1, sy - 1, Mat.SOFTWOOD, undefined, true);
            if (tall) stampCell(cells, x0, y0, wx, sy - 2, Mat.LEAVES, undefined, true);
          } else if (biome === 'snowy_taiga' && r < 0.04 * foliageDensity) {
            // Frost-bitten grass blades poking out of the snow
            stampCell(cells, x0, y0, wx, sy - 1, Mat.VINE, undefined, true);
          } else if (biome === 'barren' && r < 0.03) {
            stampCell(cells, x0, y0, wx, sy - 1, Mat.ASH, undefined, true);
          }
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
      if (isNearFixedStructure(ctx, seed, tx, 22)) continue;

      const w = computeSurfaceWeights(ctx, tx);
      const biome = w.dominant;
      const sy = computeSurfaceYFromContext(ctx, tx, w, terrainScale);

      const roll = (h & 0xffff) / 65536;
      if (biome === 'meadow' && sy <= Y_SEA_LEVEL - 7) {
        if (roll < 0.48 * foliageDensity) {
          const kindRoll = (h >>> 16) % 10;
          if (kindRoll < 6) {
            const height = 28 + ((h >>> 8) % 15); // 28..42
            const trunkW = height >= 36 ? 4 : 3; // 3..4
            const canopyR = 11 + ((h >>> 12) % 6); // 11..16
            stampOakTree(cells, x0, y0, tx, sy, height, canopyR, trunkW, Mat.HARDWOOD, false, h);
          } else {
            const height = 26 + ((h >>> 8) % 12); // 26..37
            stampBirchTree(cells, x0, y0, tx, sy, height, h);
          }
        }
      } else if (biome === 'forest' && sy <= Y_SEA_LEVEL - 5) {
        if (roll < 0.72 * foliageDensity) {
          const kindRoll = (h >>> 24) % 10;
          if (kindRoll < 4) {
            // Tall pine
            const height = 42 + ((h >>> 8) % 19); // 42..60
            const trunkW = 3 + ((h >>> 15) & 1); // 3..4
            stampConiferTree(cells, x0, y0, tx, sy, height, trunkW, h);
          } else if (kindRoll < 8) {
            // Towering redwood
            const height = 60 + ((h >>> 8) % 29); // 60..88
            const trunkW = 4 + ((h >>> 15) % 3); // 4..6
            stampConiferTree(cells, x0, y0, tx, sy, height, trunkW, h);
          } else {
            // Forest willow
            const height = 30 + ((h >>> 8) % 12); // 30..41
            stampWeepingWillow(cells, x0, y0, tx, sy, height, h);
          }
        }
      } else if (biome === 'canyon_desert' && sy <= Y_SEA_LEVEL - 2) {
        if (sy >= Y_SEA_LEVEL - 10) {
          if (roll < 0.24 * foliageDensity) {
            const height = 24 + ((h >>> 8) % 13); // 24..36
            const lean = ((h >>> 20) & 1) === 0 ? 1 : -1;
            stampOasisPalm(cells, x0, y0, tx, sy, height, lean);
          }
        } else if (roll < 0.22 * foliageDensity) {
          const height = 16 + ((h >>> 8) % 13); // 16..28
          stampSaguaroCactus(cells, x0, y0, tx, sy, height, h);
        }
      } else if (biome === 'alpine_glacier') {
        if (sy < -45 && roll < 0.08) {
          // Rare cascading alpine waterfalls from high glacial cliffs
          const dropLen = 26 + ((h >>> 8) % 30);
          for (let dy = 0; dy < dropLen; dy++) {
            const wy = sy + dy;
            stampCell(cells, x0, y0, tx, wy, Mat.WATER, 6, true);
            stampCell(cells, x0, y0, tx + 1, wy, Mat.WATER, 6, true);
          }
        } else if (sy <= -8 && sy >= -120 && roll < 0.14 * foliageDensity) {
          const height = 24 + ((h >>> 8) % 14); // 24..37
          stampFrostPine(cells, x0, y0, tx, sy, height, h);
        }
      } else if (biome === 'aurora' && sy <= Y_SEA_LEVEL - 4) {
        if (roll < 0.48 * foliageDensity) {
          if (((h >>> 20) % 3) === 0) {
            const height = 28 + ((h >>> 8) % 12); // 28..39
            stampAuroraWillow(cells, x0, y0, tx, sy, height, h);
          } else {
            const height = 34 + ((h >>> 8) % 20); // 34..53
            stampAuroraPine(cells, x0, y0, tx, sy, height, h);
          }
        }
      } else if (biome === 'cherry' && sy <= Y_SEA_LEVEL - 4) {
        if (roll < 0.55 * foliageDensity) {
          const height = 28 + ((h >>> 8) % 14); // 28..41
          const canopyR = 11 + ((h >>> 16) % 5); // 11..15
          stampOakTree(cells, x0, y0, tx, sy, height, canopyR, 3, Mat.HARDWOOD, false, h, Mat.CHERRY_LEAVES);
        }
      } else if (biome === 'autumn_woods' && sy <= Y_SEA_LEVEL - 4) {
        if (roll < 0.55 * foliageDensity) {
          if (((h >>> 20) % 3) === 0) {
            const height = 26 + ((h >>> 8) % 14);
            stampBirchTree(cells, x0, y0, tx, sy, height, h);
          } else {
            const height = 30 + ((h >>> 8) % 16);
            stampOakTree(cells, x0, y0, tx, sy, height, 11 + ((h >>> 16) % 5), 3, Mat.HARDWOOD, false, h, Mat.AUTUMN_LEAVES);
          }
        }
      } else if (biome === 'bamboo_forest' && sy <= Y_SEA_LEVEL - 4) {
        if (roll < 0.72 * foliageDensity) {
          const count = 2 + ((h >>> 20) & 1);
          for (let b = 0; b < count; b++) {
            const bx = tx + (b - 1) * 5 + (((h >>> (b * 3)) & 3) - 1);
            const height = 26 + (((h >>> (8 + b * 2)) % 18));
            stampBambooStalk(cells, x0, y0, bx, sy, height, h ^ (b * 97));
          }
        }
      } else if (biome === 'swamp' && sy <= Y_SEA_LEVEL + 2) {
        if (roll < 0.46 * foliageDensity) {
          const height = 24 + ((h >>> 8) % 14);
          stampSwampCypress(cells, x0, y0, tx, sy, height, h);
        }
      } else if (biome === 'snowy_taiga' && sy <= Y_SEA_LEVEL - 4) {
        if (roll < 0.62 * foliageDensity) {
          if (((h >>> 20) % 5) < 3) {
            const height = 30 + ((h >>> 8) % 20);
            stampFrostPine(cells, x0, y0, tx, sy, height, h);
          } else {
            const height = 36 + ((h >>> 8) % 22);
            stampConiferTree(cells, x0, y0, tx, sy, height, 3, h);
          }
        }
      } else if (biome === 'redwood_highlands' && sy <= Y_SEA_LEVEL - 4) {
        if (roll < 0.72 * foliageDensity) {
          const height = 52 + ((h >>> 8) % 24); // 52..75 towering ancient redwoods
          stampConiferTree(cells, x0, y0, tx, sy, height, 4 + ((h >>> 20) & 1), h);
        }
      } else if (biome === 'barren' && sy <= Y_SEA_LEVEL - 2) {
        if (roll < 0.08 * foliageDensity) {
          const height = 14 + ((h >>> 8) % 12); // 14..25
          stampDeadSnag(cells, x0, y0, tx, sy, height, h);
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

    // 2c. Biome-specific surface scatter (bushes, boulders, fallen timber, reeds, spires, crystals)
    const propSlotW = 34;
    const pSlot0 = Math.floor((x0 - 20) / propSlotW);
    const pSlot1 = Math.floor((x1 + 20) / propSlotW);
    for (let s = pSlot0; s <= pSlot1; s++) {
      const ph = hashInt(s, seed ^ 0xb01de4);
      const px = s * propSlotW + 8 + ((ph >>> 12) % (propSlotW - 16));
      if (px >= -52 && px <= 76) continue;
      if (isNearFixedStructure(ctx, seed, px, 10)) continue;
      const w = computeSurfaceWeights(ctx, px);
      const sy = computeSurfaceYFromContext(ctx, px, w);
      const roll = (ph & 0xffff) / 65536;

      if ((w.dominant === 'meadow' || w.dominant === 'cherry' || w.dominant === 'autumn_woods') && sy <= Y_SEA_LEVEL - 4) {
        if (roll < 0.24) {
          stampMeadowBoulder(cells, x0, y0, px, sy, 3 + ((ph >>> 8) % 3), 2 + ((ph >>> 10) % 2), ph);
        } else if (roll < 0.24 + 0.34 * foliageDensity) {
          const bushMat =
            w.dominant === 'cherry' ? Mat.CHERRY_LEAVES : w.dominant === 'autumn_woods' ? Mat.AUTUMN_LEAVES : Mat.LEAVES;
          const bw = 3 + ((ph >>> 6) % 3);
          for (let dy = 1; dy <= 3; dy++) {
            const hw = bw - (dy === 3 ? 1 : 0);
            for (let dx = -hw; dx <= hw; dx++) {
              stampCell(cells, x0, y0, px + dx, sy - dy, bushMat, undefined, true);
            }
          }
        }
      } else if ((w.dominant === 'forest' || w.dominant === 'redwood_highlands' || w.dominant === 'bamboo_forest' || w.dominant === 'snowy_taiga') && sy <= Y_SEA_LEVEL - 5) {
        if (roll < 0.32 * foliageDensity) {
          stampFallenLog(cells, x0, y0, px, sy, 8 + ((ph >>> 8) % 9), ph);
        } else if (roll < 0.50) {
          stampMeadowBoulder(cells, x0, y0, px, sy, 3 + ((ph >>> 8) % 3), 2, ph);
        }
      } else if (w.dominant === 'canyon_desert' && sy <= Y_SEA_LEVEL - 4 && roll < 0.32) {
        const h = 6 + ((ph >>> 8) % 8);
        for (let dy = 1; dy <= h; dy++) {
          const hw = dy <= 2 ? 2 : 1;
          for (let dx = -hw; dx <= hw; dx++) stampCell(cells, x0, y0, px + dx, sy - dy, Mat.SANDSTONE);
        }
      } else if (w.dominant === 'swamp' && sy <= Y_SEA_LEVEL + 2 && roll < 0.45 * foliageDensity) {
        for (let r = -1; r <= 1; r++) {
          const rh = 4 + ((ph >>> (r + 4)) & 3);
          for (let dy = 1; dy <= rh; dy++) {
            stampCell(cells, x0, y0, px + r * 2, sy - dy, dy === rh ? Mat.SOFTWOOD : Mat.LEAVES, undefined, true);
          }
        }
      } else if (w.dominant === 'aurora' && sy <= Y_SEA_LEVEL - 4 && roll < 0.30) {
        const mat = w.dominant === 'aurora' ? Mat.LUMEN_CRYSTAL : Mat.ICE;
        const h = 4 + ((ph >>> 8) % 5);
        for (let dy = 1; dy <= h; dy++) {
          stampCell(cells, x0, y0, px, sy - dy, mat, w.dominant === 'aurora' ? 24 : -6);
          if (dy <= 2) stampCell(cells, x0, y0, px + 1, sy - dy, mat, w.dominant === 'aurora' ? 24 : -6);
        }
      } else if (w.dominant === 'barren' && sy <= Y_SEA_LEVEL - 2 && roll < 0.32) {
        const h = 5 + ((ph >>> 8) % 6);
        for (let dy = 1; dy <= h; dy++) {
          stampCell(cells, x0, y0, px, sy - dy, Mat.BASALT);
          if (dy <= 3) stampCell(cells, x0, y0, px - 1, sy - dy, Mat.BASALT);
        }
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
  // FIXED PIXEL-ART STRUCTURES (sparse across surface)
  // ---------------------------------------------------------------------------
  // FIXED PIXEL-ART STRUCTURES (sparse across surface)
  // ---------------------------------------------------------------------------
  stampFixedStructures(cells, seed, ctx, x0, y0, x1, y1, terrainScale);

  // ---------------------------------------------------------------------------
  // SPAWN CAMPSITE (Campfire + Guaranteed Headroom + A-Frame Tent)
  // Stamped last so framing trees/flora can never block headroom or tent walls.
  // ---------------------------------------------------------------------------
  // FIXED PIXEL-ART STRUCTURES (sparse across surface)
  // ---------------------------------------------------------------------------
  const campY = ctx.spawnCampY;
  if (x0 <= 70 && x1 >= -24 && y0 <= campY + 4 && y1 >= campY - 48) {
    stampSpawnCampsite(cells, x0, y0, campY);
  }

  return cells;
}

export { hashFloat2D };

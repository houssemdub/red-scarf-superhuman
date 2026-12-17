import { describe, expect, it } from 'vitest';
import { CHUNK_CELLS, CHUNK_SIZE, getMat, getTempC } from '../src/sim/cell.ts';
import { isLiquidMat, isSolidMat, Mat } from '../src/sim/materials.ts';
import {
  type CellInspectInfo,
  type WorldGridView,
  Y_CAVES_START,
  Y_DEEP_CORE,
  Y_EXOSPHERE,
  Y_LAVA_SEA,
  Y_SPACE,
  Y_TROPOSPHERE,
  Y_VOID_START,
  Y_WORLD_BOTTOM,
} from '../src/types.ts';
import { EcosystemManager, MAX_CAPS, type WildlifeKind } from '../src/ecosystem/ecosystem.ts';
import { hash2D, hashInt, mulberry32, Noise2D } from '../src/world/noise.ts';
import {
  generateChunk,
  getBiomeAt,
  getChunkPreviewColor,
  getSpawnCampY,
  getSurfaceY,
} from '../src/world/worldGen.ts';

function buildGridView(seed: number, cxMin: number, cyMin: number, wChunks: number, hChunks: number): WorldGridView {
  const chunks = new Map<string, Uint32Array>();
  for (let cy = cyMin; cy < cyMin + hChunks; cy++) {
    for (let cx = cxMin; cx < cxMin + wChunks; cx++) {
      chunks.set(`${cx},${cy}`, generateChunk(seed, cx, cy));
    }
  }

  const originX = cxMin * CHUNK_SIZE;
  const originY = cyMin * CHUNK_SIZE;
  const width = wChunks * CHUNK_SIZE;
  const height = hChunks * CHUNK_SIZE;

  const getCell = (wx: number, wy: number): number => {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cy = Math.floor(wy / CHUNK_SIZE);
    const chunk = chunks.get(`${cx},${cy}`);
    if (!chunk) return 0;
    const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const ly = ((wy % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return chunk[(ly << 7) | lx];
  };

  return {
    originX,
    originY,
    width,
    height,
    getMat(wx: number, wy: number): number {
      return getMat(getCell(wx, wy));
    },
    getTempC(wx: number, wy: number): number {
      return getTempC(getCell(wx, wy));
    },
    isSolid(wx: number, wy: number): boolean {
      return isSolidMat(getMat(getCell(wx, wy)));
    },
    isLiquid(wx: number, wy: number): boolean {
      return isLiquidMat(getMat(getCell(wx, wy)));
    },
    inspect(wx: number, wy: number): CellInspectInfo | null {
      const cell = getCell(wx, wy);
      const mat = getMat(cell) as Mat;
      return {
        wx,
        wy,
        cx: Math.floor(wx / CHUNK_SIZE),
        cy: Math.floor(wy / CHUNK_SIZE),
        mat,
        tempC: getTempC(cell),
        solid: isSolidMat(mat),
      };
    },
  };
}

function countMatsInChunk(cells: Uint32Array): Map<number, number> {
  const counts = new Map<number, number>();
  for (let i = 0; i < cells.length; i++) {
    const m = getMat(cells[i]);
    counts.set(m, (counts.get(m) ?? 0) + 1);
  }
  return counts;
}

describe('Noise & PRNG determinism', () => {
  it('produces deterministic hashes, mulberry32 streams, and simplex noise', () => {
    expect(hashInt(42, 1337)).toBe(hashInt(42, 1337));
    expect(hash2D(-17, 99, 1337)).toBe(hash2D(-17, 99, 1337));
    expect(hash2D(-17, 99, 1337)).not.toBe(hash2D(-17, 99, 1338));

    const r1 = mulberry32(999);
    const r2 = mulberry32(999);
    for (let i = 0; i < 20; i++) {
      const v = r1();
      expect(v).toBe(r2());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }

    const n1 = new Noise2D(12345);
    const n2 = new Noise2D(12345);
    expect(n1.noise2D(12.34, -56.78)).toBe(n2.noise2D(12.34, -56.78));
    expect(n1.fbm(0.5, 0.75, 4)).toBe(n2.fbm(0.5, 0.75, 4));
    expect(n1.ridged(1.2, -3.4, 3)).toBe(n2.ridged(1.2, -3.4, 3));
    expect(n1.ridged(1.2, -3.4, 3)).toBeGreaterThanOrEqual(0);
    expect(n1.ridged(1.2, -3.4, 3)).toBeLessThanOrEqual(1);
  });
});

describe('World Generator (worldGen)', () => {
  const SEED = 202604;

  it('generates identical Uint32Array(16384) chunks deterministically for the same seed', () => {
    const a = generateChunk(SEED, 0, 0);
    const b = generateChunk(SEED, 0, 0);
    const diffSeed = generateChunk(SEED + 999, 0, 0);

    expect(a.length).toBe(CHUNK_CELLS);
    expect(a).toEqual(b);

    let diffs = 0;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== diffSeed[i]) diffs++;
    }
    expect(diffs).toBeGreaterThan(200);
  });

  it('maintains smooth surface height continuity across chunk borders', () => {
    let maxStep = 0;
    for (let cx = -32; cx <= 32; cx++) {
      const borderX = cx * CHUNK_SIZE;
      const leftY = getSurfaceY(SEED, borderX - 1);
      const rightY = getSurfaceY(SEED, borderX);
      const step = Math.abs(rightY - leftY);
      if (step > maxStep) maxStep = step;
      // Adjacent cells across a chunk border must never have an abrupt cliff seam
      expect(step).toBeLessThanOrEqual(6);
    }
    expect(maxStep).toBeLessThanOrEqual(6);
  });

  it('reports expected altitude strata via getBiomeAt', () => {
    expect(getBiomeAt(SEED, 0, Y_VOID_START - 100)).toBe('void');
    expect(getBiomeAt(SEED, 0, Y_SPACE - 100)).toBe('outer_space');
    expect(getBiomeAt(SEED, 0, Y_EXOSPHERE - 100)).toBe('exosphere');
    expect(getBiomeAt(SEED, 0, Y_TROPOSPHERE - 100)).toBe('troposphere');
    expect(getBiomeAt(SEED, 0, Y_DEEP_CORE + 100)).toBe('deep_core');
    expect(getBiomeAt(SEED, 0, Y_LAVA_SEA + 100)).toBe('lava_sea');
    expect(['caverns', 'moss_grotto', 'crystal_cathedral']).toContain(
      getBiomeAt(SEED, 0, Y_CAVES_START + 200)
    );
  });

  it('caps the world with an empty void above and a molten sea over bedrock below', () => {
    const voidCy = Math.floor((Y_VOID_START - 200) / CHUNK_SIZE);
    const voidChunk = generateChunk(SEED, 0, voidCy);
    let voidCells = 0;
    for (let i = 0; i < voidChunk.length; i++) {
      if (getMat(voidChunk[i]) !== Mat.AIR) voidCells++;
    }
    expect(voidCells).toBe(0);

    const lavaCy = Math.floor((Y_LAVA_SEA + 120) / CHUNK_SIZE);
    const lavaTotals = countMatsInChunk(generateChunk(SEED, 0, lavaCy));
    expect(lavaTotals.get(Mat.MAGMA) ?? 0).toBeGreaterThan(10000);

    const floorCy = Math.floor((Y_WORLD_BOTTOM + 100) / CHUNK_SIZE);
    const floorTotals = countMatsInChunk(generateChunk(SEED, 0, floorCy));
    expect(floorTotals.get(Mat.BEDROCK) ?? 0).toBe(CHUNK_CELLS);
  });

  it('populates Outer Space stratum with asteroids, comet ice, and space dust', () => {
    const totals = new Map<number, number>();
    const spaceCy = Math.floor((Y_SPACE - 300) / CHUNK_SIZE);
    for (let cy = spaceCy - 2; cy <= spaceCy; cy++) {
      for (let cx = -3; cx <= 3; cx++) {
        const counts = countMatsInChunk(generateChunk(SEED, cx, cy));
        for (const [m, c] of counts) totals.set(m, (totals.get(m) ?? 0) + c);
      }
    }

    expect(totals.get(Mat.ASTEROID) ?? 0).toBeGreaterThan(200);
    expect(totals.get(Mat.COMET_ICE) ?? 0).toBeGreaterThan(50);
    expect(totals.get(Mat.SPACE_DUST) ?? 0).toBeGreaterThan(50);
  });

  it('populates Troposphere stratum with cloud banks', () => {
    let cloudCells = 0;
    const cloudCy = Math.floor(-560 / CHUNK_SIZE);
    for (let cx = -3; cx <= 3; cx++) {
      const counts = countMatsInChunk(generateChunk(SEED, cx, cloudCy));
      cloudCells += counts.get(Mat.CLOUD) ?? 0;
    }
    expect(cloudCells).toBeGreaterThan(100);
  });

  it('populates Surface biomes with grass, topsoil, flora, sand/sandstone, water, and snow/granite', () => {
    const totals = new Map<number, number>();
    for (let cx = -18; cx <= 18; cx++) {
      for (let cy = -1; cy <= 1; cy++) {
        const counts = countMatsInChunk(generateChunk(SEED, cx, cy));
        for (const [m, c] of counts) totals.set(m, (totals.get(m) ?? 0) + c);
      }
    }

    expect(totals.get(Mat.GRASS) ?? 0).toBeGreaterThan(100);
    expect(totals.get(Mat.TOPSOIL) ?? 0).toBeGreaterThan(500);
    expect(totals.get(Mat.GRANITE) ?? 0).toBeGreaterThan(1000);
    expect((totals.get(Mat.HARDWOOD) ?? 0) + (totals.get(Mat.SOFTWOOD) ?? 0)).toBeGreaterThan(50);
    expect(totals.get(Mat.LEAVES) ?? 0).toBeGreaterThan(200);
    expect(totals.get(Mat.WATER) ?? 0).toBeGreaterThan(500);
    expect((totals.get(Mat.SAND) ?? 0) + (totals.get(Mat.WET_SAND) ?? 0) + (totals.get(Mat.SANDSTONE) ?? 0)).toBeGreaterThan(200);
  });

  it('populates Subterranean Caves with tunnels, glowing moss, quartz, oil/gas, and ores', () => {
    const totals = new Map<number, number>();
    const startCy = Math.floor((Y_CAVES_START + 100) / CHUNK_SIZE);
    for (let cy = startCy; cy <= startCy + 5; cy++) {
      for (let cx = -4; cx <= 4; cx++) {
        const counts = countMatsInChunk(generateChunk(SEED, cx, cy));
        for (const [m, c] of counts) totals.set(m, (totals.get(m) ?? 0) + c);
      }
    }

    expect(totals.get(Mat.AIR) ?? 0).toBeGreaterThan(5000); // carved tunnels
    expect(totals.get(Mat.GRANITE) ?? 0).toBeGreaterThan(10000);
    expect(totals.get(Mat.GLOWING_MOSS) ?? 0).toBeGreaterThan(20);
    expect(totals.get(Mat.QUARTZ) ?? 0).toBeGreaterThan(20);
    expect((totals.get(Mat.OIL) ?? 0) + (totals.get(Mat.NATURAL_GAS) ?? 0)).toBeGreaterThan(100);
    expect(totals.get(Mat.IRON) ?? 0).toBeGreaterThan(100);
    expect(totals.get(Mat.COPPER) ?? 0).toBeGreaterThan(50);
    expect(totals.get(Mat.GOLD) ?? 0).toBeGreaterThan(10);
  });

  it('populates Mantle & Deep Core with basalt, obsidian, bedrock, quartz geodes, and 1350°C magma', () => {
    const totals = new Map<number, number>();
    let hotMagmaFound = 0;
    const coreCy = Math.floor((Y_DEEP_CORE + 260) / CHUNK_SIZE);

    for (let cy = coreCy; cy <= coreCy + 2; cy++) {
      for (let cx = -3; cx <= 3; cx++) {
        const cells = generateChunk(SEED, cx, cy);
        for (let i = 0; i < cells.length; i++) {
          const m = getMat(cells[i]);
          totals.set(m, (totals.get(m) ?? 0) + 1);
          if (m === Mat.MAGMA && getTempC(cells[i]) >= 1340) {
            hotMagmaFound++;
          }
        }
      }
    }

    expect(totals.get(Mat.BASALT) ?? 0).toBeGreaterThan(1000);
    expect(totals.get(Mat.OBSIDIAN) ?? 0).toBeGreaterThan(500);
    expect(totals.get(Mat.MAGMA) ?? 0).toBeGreaterThan(500);
    expect(hotMagmaFound).toBeGreaterThan(500);
    expect(totals.get(Mat.BEDROCK) ?? 0).toBeGreaterThan(100);
    expect(totals.get(Mat.QUARTZ) ?? 0).toBeGreaterThan(50);
  });

  it('stamps towering meadow and forest trees (>= 24 cells tall above surface)', () => {
    let tallestAboveSurf = 0;
    const grid = buildGridView(SEED, -8, -1, 17, 2);

    for (let wx = grid.originX; wx < grid.originX + grid.width; wx++) {
      const biome = getBiomeAt(SEED, wx, 0);
      if (biome !== 'meadow' && biome !== 'forest') continue;
      const sy = getSurfaceY(SEED, wx);
      for (let wy = sy - 1; wy >= grid.originY; wy--) {
        const m = grid.getMat(wx, wy);
        if (m === Mat.HARDWOOD || m === Mat.SOFTWOOD || m === Mat.LEAVES) {
          const heightAbove = sy - wy;
          if (heightAbove > tallestAboveSurf) tallestAboveSurf = heightAbove;
        }
      }
    }

    expect(tallestAboveSurf).toBeGreaterThanOrEqual(24);
  });

  it('returns valid hex preview colors via getChunkPreviewColor for space, meadow, and core', () => {
    const hexRe = /^#[0-9a-f]{6}$/i;
    const spaceCy = Math.floor((Y_SPACE - 200) / CHUNK_SIZE);
    const coreCy = Math.floor((Y_DEEP_CORE + 200) / CHUNK_SIZE);

    const spaceColor = getChunkPreviewColor(SEED, 0, spaceCy);
    const meadowColor = getChunkPreviewColor(SEED, 0, 0);
    const coreColor = getChunkPreviewColor(SEED, 0, coreCy);

    expect(spaceColor).toMatch(hexRe);
    expect(meadowColor).toMatch(hexRe);
    expect(coreColor).toMatch(hexRe);
    expect(spaceColor).not.toBe(meadowColor);
    expect(meadowColor).not.toBe(coreColor);
  });

  it('generates flat Spawn Campsite with campfire embers, A-frame tent, and clear hero headroom', () => {
    for (const s of [SEED, 42, 987654, 1337]) {
      const campY = getSpawnCampY(s);
      expect(campY).toBeGreaterThanOrEqual(-6);
      expect(campY).toBeLessThanOrEqual(22);

      // Flat clearing ground matches getSpawnCampY across wx = -16..+26 (including wx = 0)
      expect(getSurfaceY(s, 0)).toBe(campY);
      for (let wx = -16; wx <= 26; wx++) {
        expect(getSurfaceY(s, wx)).toBe(campY);
      }

      // Build 2x2 chunk window around spawn (cx = -1..0, cy = -1..0)
      const grid = buildGridView(s, -1, -1, 2, 2);

      // Ground directly under campfire is solid
      expect(grid.isSolid(0, campY)).toBe(true);

      // Campfire glowing embers around wx = 0, wy = campY - 2 (and center campY - 3)
      for (let wx = -2; wx <= 2; wx++) {
        expect(grid.getMat(wx, campY - 2)).toBe(Mat.EMBER);
        expect(grid.getTempC(wx, campY - 2)).toBeGreaterThanOrEqual(400);
      }
      expect(grid.getMat(0, campY - 3)).toBe(Mat.EMBER);
      expect(grid.getMat(0, campY - 4)).toBe(Mat.FIRE);
      expect(grid.getMat(0, campY - 1)).toBe(Mat.HARDWOOD);

      // Grand player-scaled two-story log cabin + porch (wx = +6..+69) + wooden bench (wx = -15..-7)
      let woodCount = 0;
      for (let wy = campY - 44; wy <= campY - 1; wy++) {
        for (let wx = 6; wx <= 69; wx++) {
          const m = grid.getMat(wx, wy);
          if (m === Mat.HARDWOOD || m === Mat.SOFTWOOD) woodCount++;
        }
      }
      expect(woodCount).toBeGreaterThanOrEqual(40);
      expect(grid.getMat(41, campY - 44)).toBe(Mat.HARDWOOD);
      expect(grid.getMat(33, campY - 16)).toBe(Mat.GOLD);
      expect(grid.getMat(58, campY - 40)).toBe(Mat.BASALT);
      expect(grid.getMat(41, campY - 39)).toBe(Mat.TENT_CLOTH);
      expect(grid.getMat(-10, campY - 2)).toBe(Mat.SOFTWOOD);

      // Open clear Mat.AIR headroom directly above campfire (wx = -4..+4, wy = campY - 20 .. campY - 7)
      for (let wy = campY - 20; wy <= campY - 7; wy++) {
        for (let wx = -4; wx <= 4; wx++) {
          expect(grid.getMat(wx, wy)).toBe(Mat.AIR);
        }
      }
    }
  });

  it('fills alpine glacier tarns only inside real bowls with a flat surface below both rims', () => {
    // Invariant for every alpine column: if ice/water sits above the surface, the surface
    // must be a bowl floor — higher rims on BOTH sides within 40 cells — and the water
    // surface must be flat at max(rims, floor - 20) with no ice/water stacked above it.
    let tarnColumns = 0;
    let dryColumns = 0;
    const SEEDS = [SEED, 42, 987654, 1337, 356874];
    for (const s of SEEDS) {
      for (let wx = -4200; wx <= 4200; wx += 29) {
        const sy = getSurfaceY(s, wx);
        if (sy > -8 || sy < -140) continue;
        if (getBiomeAt(s, wx, sy - 3) !== 'alpine_glacier') continue;

        const grid = buildGridView(
          s,
          Math.floor(wx / CHUNK_SIZE),
          Math.floor((sy - CHUNK_SIZE) / CHUNK_SIZE),
          1,
          2
        );

        // Find the topmost ice/water cell above the column's floor (max basin depth is 20).
        let waterTop: number | null = null;
        for (let wy = sy - 21; wy <= sy - 1; wy++) {
          const m = grid.getMat(wx, wy);
          if (m === Mat.ICE || m === Mat.WATER) {
            waterTop = wy;
            break;
          }
        }

        if (waterTop === null) {
          dryColumns++;
          continue;
        }
        tarnColumns++;

        // Nothing may float above the water surface (no rectangular sheet at a fixed Y)
        const above = grid.getMat(wx, waterTop - 1);
        expect(above === Mat.ICE || above === Mat.WATER).toBe(false);

        // Rims on both sides must rise to at least the water surface
        let leftMin = 1e9;
        let rightMin = 1e9;
        for (let d = 1; d <= 40; d++) {
          leftMin = Math.min(leftMin, getSurfaceY(s, wx + d));
          rightMin = Math.min(rightMin, getSurfaceY(s, wx - d));
        }
        expect(leftMin).toBeLessThanOrEqual(waterTop);
        expect(rightMin).toBeLessThanOrEqual(waterTop);

        // Surface is flat: level = max(left rim, right rim), capped to 20 deep
        const level = Math.max(leftMin, rightMin);
        expect(waterTop).toBe(Math.max(level, sy - 20));
      }
    }
    expect(tarnColumns).toBeGreaterThan(0);
    expect(dryColumns).toBeGreaterThan(tarnColumns);
  });

  it('generates aurora and barren surface biomes while keeping spawn glade meadow/forest and respecting foliageDensity', () => {
    for (let wx = -100; wx <= 130; wx += 10) {
      const b = getBiomeAt(SEED, wx, 0);
      expect(b === 'meadow' || b === 'forest').toBe(true);
    }

    let auroraWx: number | null = null;
    let barrenWx: number | null = null;
    for (const s of [SEED, 42, 1337, 987654]) {
      for (let wx = -12000; wx <= 12000; wx += 128) {
        const sy = getSurfaceY(s, wx);
        const b = getBiomeAt(s, wx, sy);
        if (b === 'aurora' && auroraWx === null) auroraWx = wx;
        if (b === 'barren' && barrenWx === null) barrenWx = wx;
        if (auroraWx !== null && barrenWx !== null) break;
      }
      if (auroraWx !== null && barrenWx !== null) break;
    }

    expect(auroraWx).not.toBeNull();
    expect(barrenWx).not.toBeNull();

    if (auroraWx !== null) {
      const cx = Math.floor(auroraWx / CHUNK_SIZE);
      const cy = Math.floor(getSurfaceY(SEED, auroraWx) / CHUNK_SIZE);
      expect(getChunkPreviewColor(SEED, cx, cy)).toMatch(/^#[0-9a-f]{6}$/i);
    }
    if (barrenWx !== null) {
      const cx = Math.floor(barrenWx / CHUNK_SIZE);
      const cy = Math.floor(getSurfaceY(SEED, barrenWx) / CHUNK_SIZE);
      expect(getChunkPreviewColor(SEED, cx, cy)).toMatch(/^#[0-9a-f]{6}$/i);
    }

    // foliageDensity: 0 suppresses random trees in non-spawn chunks
    const noFoliageCounts = countMatsInChunk(generateChunk(SEED, 4, 0, { foliageDensity: 0 }));
    expect(noFoliageCounts.get(Mat.LEAVES) ?? 0).toBe(0);
    expect(noFoliageCounts.get(Mat.WILDFLOWER) ?? 0).toBe(0);
  });
});

describe('Peaceful Ecosystem Manager (ecosystem)', () => {
  const SEED = 202604;
  const KINDS: readonly WildlifeKind[] = ['bird', 'grazer', 'fish', 'firefly', 'sprite'];

  function assertStrictCaps(eco: EcosystemManager): void {
    const byChunk = new Map<string, Record<WildlifeKind, number>>();
    for (const e of eco.getEntities()) {
      const realKey = `${Math.floor(e.x / CHUNK_SIZE)},${Math.floor(e.y / CHUNK_SIZE)}`;
      expect(e.chunkKey).toBe(realKey);
      let c = byChunk.get(realKey);
      if (!c) {
        c = { bird: 0, grazer: 0, fish: 0, firefly: 0, sprite: 0 };
        byChunk.set(realKey, c);
      }
      c[e.kind]++;
    }

    for (const [key, actual] of byChunk) {
      const reported = eco.getChunkCounts(key);
      for (const k of KINDS) {
        expect(actual[k]).toBeLessThanOrEqual(MAX_CAPS[k]);
        expect(reported[k]).toBe(actual[k]);
      }
    }
    expect(eco.validateCaps()).toBe(true);
  }

  it('strictly enforces per-chunk MAX_CAPS even at high densityMult and across movement updates', () => {
    expect(MAX_CAPS).toEqual({ bird: 2, grazer: 1, fish: 2, firefly: 2, sprite: 2 });

    const eco = new EcosystemManager();
    const grid = buildGridView(SEED, -2, -2, 5, 5);

    // Spawn at max density multiplier (1.5) around surface
    eco.syncActiveChunks(SEED, 0, 0, 2, grid, 1.5);
    expect(eco.getEntities().length).toBeGreaterThan(0);
    for (const e of eco.getEntities()) {
      expect(e.size).toBeGreaterThanOrEqual(0.85);
      expect(e.size).toBeLessThanOrEqual(1.25);
    }
    assertStrictCaps(eco);

    // Step simulation repeatedly with calm + turbulent events to test cross-chunk wandering
    for (let step = 0; step < 90; step++) {
      const shockwaves = step === 30 ? [{ x: 10, y: 0, radius: 120 }] : [];
      eco.update(1 / 30, step * 2, 0, step === 30 ? 240 : 20, 10, 0.9, grid, shockwaves);
      assertStrictCaps(eco);
    }

    // Re-sync after moving center and verify caps hold and stale chunks despawn
    eco.syncActiveChunks(SEED, 128, 0, 2, grid, 1.5);
    assertStrictCaps(eco);

    eco.clear();
    expect(eco.getEntities().length).toBe(0);
  });

  it('exhibits expected wildlife behaviors: curious grazers, scattering birds, nocturnal fireflies, and water-bound fish', () => {
    const eco = new EcosystemManager();
    // Scan enough surface window to reliably include sparse grazer, bird, and firefly spawns
    const grid = buildGridView(SEED, -3, -2, 7, 5);
    eco.syncActiveChunks(SEED, 0, 0, 3, grid, 1.5);

    const grazer = eco.getEntities().find((e) => e.kind === 'grazer');
    const bird = eco.getEntities().find((e) => e.kind === 'bird');
    const firefly = eco.getEntities().find((e) => e.kind === 'firefly');
    expect(grazer).toBeDefined();
    expect(bird).toBeDefined();
    expect(firefly).toBeDefined();

    // All spawned wildlife must have realistic normalized size (<= 1.25)
    for (const e of eco.getEntities()) {
      expect(e.size).toBeLessThanOrEqual(1.25);
    }

    // Fireflies strictly hidden at midday (0.5) and visible at night (0.05)
    if (firefly) {
      eco.update(0.05, firefly.x + 200, firefly.y, 0, 0, 0.5, grid, []);
      expect(firefly.visible).toBe(false);

      eco.update(0.05, firefly.x + 200, firefly.y, 0, 0, 0.05, grid, []);
      expect(firefly.visible).toBe(true);
    }

    // Calm low-power player near grazer -> grazer becomes curious (not grazing)
    if (grazer) {
      eco.update(0.05, grazer.x + 40, grazer.y, 10, 10, 0.5, grid, []);
      expect(grazer.state).toBe('curious');
      expect(grazer.grazing).toBe(false);

      // Meditating hero near grazer -> grazer stays curious even at higher playerPower
      eco.update(0.05, grazer.x + 40, grazer.y, 0, 50, 0.5, grid, [], true);
      expect(grazer.state).toBe('curious');

      // Shockwave near grazer -> grazer flees
      eco.update(0.05, grazer.x + 40, grazer.y, 10, 10, 0.5, grid, [
        { x: grazer.x, y: grazer.y, radius: 60 },
      ]);
      expect(grazer.state).toBe('flee');
    }

    // Supersonic player near bird -> bird scatters/flees
    if (bird) {
      eco.update(0.05, bird.x + 30, bird.y, 260, 40, 0.5, grid, []);
      expect(bird.state).toBe('flee');
    }

    // Find an ocean chunk and verify fish spawn and remain inside Mat.WATER
    let oceanCx: number | null = null;
    for (let cx = -30; cx <= 30; cx++) {
      if (getBiomeAt(SEED, cx * CHUNK_SIZE + 64, 64) === 'ocean') {
        oceanCx = cx;
        break;
      }
    }
    expect(oceanCx).not.toBeNull();
    if (oceanCx !== null) {
      const oceanEco = new EcosystemManager();
      const oceanGrid = buildGridView(SEED, oceanCx - 2, 0, 5, 3);
      oceanEco.syncActiveChunks(SEED, oceanCx * CHUNK_SIZE + 64, 96, 2, oceanGrid, 1.5);
      const fishes = oceanEco.getEntities().filter((e) => e.kind === 'fish');
      expect(fishes.length).toBeGreaterThan(0);

      for (let t = 0; t < 20; t++) {
        oceanEco.update(0.05, oceanCx * CHUNK_SIZE, 96, 10, 5, 0.5, oceanGrid, []);
      }
      for (const f of fishes) {
        expect(f.size).toBeLessThanOrEqual(1.25);
        expect(oceanGrid.getMat(Math.round(f.x), Math.round(f.y))).toBe(Mat.WATER);
      }
      assertStrictCaps(oceanEco);
    }
  });
});

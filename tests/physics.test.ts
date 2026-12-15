import { describe, expect, it } from 'vitest';
import { CHUNK_CELLS, getMat, getTempC, packCell } from '../src/sim/cell.ts';
import { ChunkManager } from '../src/sim/chunkManager.ts';
import { MAT_ELECTRIC, MAT_EMISSIVE, MAT_HEAT_CAPACITY, Mat } from '../src/sim/materials.ts';
import { PhysicsEngine } from '../src/sim/physicsStep.ts';
import { Y_SPACE } from '../src/types.ts';

/** Zero-filled chunks decode to -200 C; use ambient air where temperature matters. */
function createAmbientWorld(centerX = 0, centerY = 0, structuralCollapse = true) {
  const chunks = new ChunkManager(1, 1, () => new Uint32Array(CHUNK_CELLS).fill(packCell(Mat.AIR, 20)));
  chunks.updateCenter(centerX, centerY);
  const engine = new PhysicsEngine(chunks, structuralCollapse);
  return { chunks, engine };
}

function createBlankWorld(centerX = 0, centerY = 0, structuralCollapse = true) {
  const chunks = new ChunkManager(1, 1, () => new Uint32Array(CHUNK_CELLS));
  chunks.updateCenter(centerX, centerY);
  const engine = new PhysicsEngine(chunks, structuralCollapse);
  return { chunks, engine };
}

function countMatInRect(
  chunks: ChunkManager,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  mat: Mat
): number {
  let count = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (getMat(chunks.getCell(x, y)) === mat) count++;
    }
  }
  return count;
}

describe('cellular physics engine', () => {
  it('boils water into steam and freezes water into ice via temperature thresholds', () => {
    const { chunks, engine } = createBlankWorld(0, 0);

    // Build small sealed granite basins so water doesn't fall out of bounds
    engine.applyRect(-20, 5, -10, 12, Mat.GRANITE, false);
    engine.applyRect(10, 5, 20, 12, Mat.GRANITE, false);

    // Hot water (>= 100°C) -> Steam
    chunks.setCell(-15, 10, packCell(Mat.WATER, 130));
    // Sub-zero water (<= 0°C) -> Ice
    chunks.setCell(15, 10, packCell(Mat.WATER, -25));

    engine.step();

    expect(countMatInRect(chunks, -19, 6, -11, 11, Mat.STEAM)).toBeGreaterThanOrEqual(1);
    expect(countMatInRect(chunks, 11, 6, 19, 11, Mat.ICE)).toBeGreaterThanOrEqual(1);
  });

  it('reacts topsoil + water into mud', () => {
    const { chunks, engine } = createBlankWorld(0, 0);

    // Grounded bedrock basin holding topsoil floor with water pooled directly on top
    engine.applyRect(-9, 16, 9, 16, Mat.BEDROCK, true);
    engine.applyRect(-8, 12, 8, 15, Mat.TOPSOIL, true);
    engine.applyRect(-6, 8, 6, 11, Mat.WATER, true);
    // Bedrock walls to contain water
    engine.applyRect(-9, 6, -9, 16, Mat.BEDROCK, true);
    engine.applyRect(9, 6, 9, 16, Mat.BEDROCK, true);

    for (let t = 0; t < 25; t++) {
      engine.step();
    }

    expect(countMatInRect(chunks, -8, 8, 8, 15, Mat.MUD)).toBeGreaterThan(0);
  });

  it('melts sand into molten glass at high heat and solidifies it into glass upon cooling', () => {
    const { chunks, engine } = createBlankWorld(0, 0);

    // Bedrock crucible holding sand
    engine.applyRect(-5, 10, 5, 10, Mat.BEDROCK, true);
    engine.applyRect(-5, 4, -5, 10, Mat.BEDROCK, true);
    engine.applyRect(5, 4, 5, 10, Mat.BEDROCK, true);

    for (let x = -3; x <= 3; x++) {
      chunks.setCell(x, 9, packCell(Mat.SAND, 1850));
    }

    engine.step();
    expect(countMatInRect(chunks, -4, 5, 4, 9, Mat.MOLTEN_GLASS)).toBeGreaterThan(0);

    // Cool the crucible below molten glass freezing point (900°C)
    engine.applyThermalBrush(0, 9, 6, -1500);
    engine.step();

    expect(countMatInRect(chunks, -4, 5, 4, 9, Mat.GLASS)).toBeGreaterThan(0);
  });

  it('quenches magma + water into obsidian + steam', () => {
    const { chunks, engine } = createBlankWorld(0, 0);

    // Sealed bedrock basin so magma & water contact directly
    engine.applyRect(-10, 15, 10, 16, Mat.BEDROCK, true);
    engine.applyRect(-10, 2, -10, 16, Mat.BEDROCK, true);
    engine.applyRect(10, 2, 10, 16, Mat.BEDROCK, true);

    engine.applyRect(-8, 12, 8, 14, Mat.MAGMA, true);
    engine.applyRect(-8, 9, 8, 11, Mat.WATER, true);

    for (let t = 0; t < 15; t++) {
      engine.step();
    }

    expect(countMatInRect(chunks, -9, 2, 9, 15, Mat.OBSIDIAN)).toBeGreaterThan(0);
    expect(countMatInRect(chunks, -9, -10, 9, 15, Mat.STEAM)).toBeGreaterThan(0);
  });

  it('detonates natural gas when contacted by a spark', () => {
    const { chunks, engine } = createBlankWorld(0, 0);

    // Surround a gas pocket with soft topsoil so we can verify blast excavation
    engine.applyRect(-12, -12, 12, 12, Mat.TOPSOIL, true);
    engine.applyRect(-3, -3, 3, 3, Mat.NATURAL_GAS, true);
    chunks.setCell(0, 0, packCell(Mat.SPARK, 900));

    let sawExplosion = false;
    for (let t = 0; t < 5; t++) {
      const events = engine.step();
      if (events.some((e) => e.kind === 'explosion')) {
        sawExplosion = true;
      }
    }

    expect(sawExplosion).toBe(true);
    // Gas pocket + adjacent topsoil should be blasted into air/fire
    const remainingGas = countMatInRect(chunks, -3, -3, 3, 3, Mat.NATURAL_GAS);
    expect(remainingGas).toBeLessThan(10);
  });

  it('collapses unsupported solid overhangs beyond maxSpan into breakInto powder', () => {
    const { chunks, engine } = createBlankWorld(0, 0, true);

    // Grounded bedrock-supported granite pillar at x = 0 from y = 10..20
    engine.applyRect(0, 10, 0, 20, Mat.GRANITE, true);
    engine.applyRect(0, 21, 0, 21, Mat.BEDROCK, true);
    // Horizontal topsoil cantilever (maxSpan = 2) extending from x = 1..8 at y = 10 over air
    engine.applyRect(1, 10, 8, 10, Mat.TOPSOIL, true);

    // Structural collapse runs every 4 ticks
    for (let t = 0; t < 8; t++) {
      engine.step();
    }

    // Supported cells within maxSpan=2 (x=1, x=2) remain topsoil
    expect(getMat(chunks.getCell(1, 10))).toBe(Mat.TOPSOIL);
    expect(getMat(chunks.getCell(2, 10))).toBe(Mat.TOPSOIL);

    // Unsupported far end (x=4..8) crumbled into gravel and fell
    expect(getMat(chunks.getCell(6, 10))).not.toBe(Mat.TOPSOIL);
    expect(countMatInRect(chunks, 3, 10, 9, 25, Mat.GRAVEL)).toBeGreaterThan(0);
  });

  it('keeps powders and liquids stably floating in 0G outer space', () => {
    const spaceY = Y_SPACE - 120;
    const { chunks, engine } = createBlankWorld(0, spaceY, true);

    chunks.setCell(0, spaceY, packCell(Mat.SAND, -150));
    chunks.setCell(4, spaceY, packCell(Mat.WATER, 20));
    chunks.setCell(8, spaceY, packCell(Mat.SPACE_DUST, -180));

    for (let t = 0; t < 15; t++) {
      engine.step();
    }

    expect(getMat(chunks.getCell(0, spaceY))).toBe(Mat.SAND);
    expect(getMat(chunks.getCell(4, spaceY))).toBe(Mat.WATER);
    expect(getMat(chunks.getCell(8, spaceY))).toBe(Mat.SPACE_DUST);
  });

  it('allows Ascended Stage 3 explosions to crack bedrock while Stage 0 cannot', () => {
    const { chunks, engine } = createBlankWorld(0, 0);

    engine.applyRect(-10, -10, 10, 10, Mat.BEDROCK, true);
    engine.explodeAt(0, 0, 20, true, 0);
    expect(getMat(chunks.getCell(0, 0))).toBe(Mat.BEDROCK);

    engine.explodeAt(0, 0, 22, true, 3);
    expect(getMat(chunks.getCell(0, 0))).not.toBe(Mat.BEDROCK);
  });

  it('packs RGBA8 snapshots with sky column attenuation and emissive boost', () => {
    const { chunks } = createBlankWorld(0, 0);
    const { originX, originY, width, height } = chunks.getOrigin();

    // Enclosed granite cavern roof & side walls so sky doesn't leak from the sides
    for (let x = -30; x <= 30; x++) {
      for (let y = 0; y <= 6; y++) {
        chunks.setCell(x, y, packCell(Mat.GRANITE, 20, 2, 0, 0, 0));
      }
    }
    for (let y = 7; y <= 24; y++) {
      for (let t = 0; t < 4; t++) {
        chunks.setCell(-30 + t, y, packCell(Mat.GRANITE, 20, 2, 0, 0, 0));
        chunks.setCell(30 - t, y, packCell(Mat.GRANITE, 20, 2, 0, 0, 0));
      }
    }
    chunks.setCell(-12, 12, packCell(Mat.MAGMA, 1350, 1, 0, 0, 0));

    const out = new Uint8Array(width * height * 4);
    chunks.packSnapshot(out, 0.5); // noon

    const idx = (wx: number, wy: number) => ((wy - originY) * width + (wx - originX)) * 4;

    // Sky above roof is brightly lit
    expect(out[idx(0, -5) + 3]).toBeGreaterThan(240);
    // Deep inside enclosed cavern away from magma is dark
    expect(out[idx(15, 12) + 3]).toBeLessThan(40);
    // Magma cell itself is strongly emissive and carries Mat.MAGMA in R
    expect(out[idx(-12, 12)]).toBe(Mat.MAGMA);
    expect(out[idx(-12, 12) + 3]).toBeGreaterThan(230);
  });

  it('persists destroyed chunks in sessionCache across eviction until setSeed resets the world', () => {
    let genCalls = 0;
    const solidGenerator = () => {
      genCalls++;
      const arr = new Uint32Array(CHUNK_CELLS);
      arr.fill(packCell(Mat.GRANITE, 20));
      return arr;
    };

    const chunks = new ChunkManager(42, 1, solidGenerator);
    chunks.updateCenter(0, 0);
    expect(getMat(chunks.getCell(10, 10))).toBe(Mat.GRANITE);

    // Carve a crater in chunk (0, 0)
    for (let y = 5; y <= 15; y++) {
      for (let x = 5; x <= 15; x++) {
        chunks.setCell(x, y, 0);
      }
    }
    expect(getMat(chunks.getCell(10, 10))).toBe(Mat.AIR);

    // Prewarm an outer-ring chunk outside the active 3x3 window
    const pre = chunks.prewarmChunk(3, 0);
    expect(pre.loaded).toBe(true);
    expect(chunks.isChunkCachedOrLoaded(3, 0)).toBe(true);

    // Move far away so chunk (0, 0) is evicted into sessionCache
    chunks.updateCenter(2000, 0);
    expect(chunks.getSessionCacheSize()).toBeGreaterThan(0);

    const callsBeforeReturn = genCalls;
    // Return to (0, 0): chunk must restore from sessionCache without regenerating
    chunks.updateCenter(0, 0);
    expect(genCalls).toBe(callsBeforeReturn);
    expect(getMat(chunks.getCell(10, 10))).toBe(Mat.AIR);

    // Reset world via setSeed(): sessionCache clears and chunk regenerates fresh granite
    chunks.setSeed(99);
    chunks.updateCenter(0, 0);
    expect(getMat(chunks.getCell(10, 10))).toBe(Mat.GRANITE);
  });

  it('keeps falling water free of 90°C steam spam and precipitates real snow and rain weather', () => {
    // 1. Waterfall splash into a water pool should never spawn hot steam
    const { chunks: wChunks, engine: wEngine } = createBlankWorld(0, 0);
    wEngine.applyRect(-12, 24, 12, 25, Mat.BEDROCK, true);
    wEngine.applyRect(-12, 0, -12, 25, Mat.BEDROCK, true);
    wEngine.applyRect(12, 0, 12, 25, Mat.BEDROCK, true);
    // Pool at bottom + water column falling from above
    wEngine.applyRect(-11, 18, 11, 23, Mat.WATER, true);
    wEngine.applyRect(-4, 2, 4, 10, Mat.WATER, true);

    for (let t = 0; t < 40; t++) {
      wEngine.step('clear');
    }
    expect(countMatInRect(wChunks, -12, -10, 12, 24, Mat.STEAM)).toBe(0);

    // 2. step('snow') precipitates real Mat.SNOW in open sky
    const { chunks: sChunks, engine: sEngine } = createBlankWorld(0, 0);
    const sOrig = sChunks.getOrigin();
    for (let t = 0; t < 6; t++) {
      sEngine.step('snow');
    }
    const snowCount = countMatInRect(
      sChunks,
      sOrig.originX,
      sOrig.originY,
      sOrig.originX + sOrig.width - 1,
      sOrig.originY + 80,
      Mat.SNOW
    );
    expect(snowCount).toBeGreaterThan(0);

    // 3. step('rain') precipitates real Mat.WATER in open sky
    const { chunks: rChunks, engine: rEngine } = createBlankWorld(0, 0);
    const rOrig = rChunks.getOrigin();
    for (let t = 0; t < 6; t++) {
      rEngine.step('rain');
    }
    const rainCount = countMatInRect(
      rChunks,
      rOrig.originX,
      rOrig.originY,
      rOrig.originX + rOrig.width - 1,
      rOrig.originY + 80,
      Mat.WATER
    );
    expect(rainCount).toBeGreaterThan(0);
  });

  it('executes the 4 ascended superhuman powers: lightning, earth pillar, solar flare, and void rift', () => {
    // 1. applyLightningBolt: sparks, heats, fuses sand -> molten glass, emits lightning
    {
      const { chunks, engine } = createBlankWorld(0, 0);
      engine.applyRect(-10, 12, 10, 20, Mat.SAND, true);
      engine.applyLightningBolt(0, -25, 0, 14, 1.5, 2);

      const sparks = countMatInRect(chunks, -20, -26, 20, 15, Mat.SPARK);
      const glass = countMatInRect(chunks, -12, 10, 12, 20, Mat.MOLTEN_GLASS);
      expect(sparks).toBeGreaterThan(5);
      expect(glass).toBeGreaterThan(0);
    }

    // 2. applyEarthPillar: raises solid granite/sandstone monolith upward from ground
    {
      const { chunks, engine } = createBlankWorld(0, 0);
      engine.applyRect(-20, 20, 20, 24, Mat.BEDROCK, true);
      engine.applyEarthPillar(0, 10, 8, 22, 1.2, 1);

      const granite = countMatInRect(chunks, -10, -5, 10, 20, Mat.GRANITE);
      const sandstone = countMatInRect(chunks, -10, -5, 10, 20, Mat.SANDSTONE);
      expect(granite + sandstone).toBeGreaterThan(40);
    }

    // 3. spawnSolarFlare: travels, renders glowing core in overlay, superheats and detonates on heavy solid
    {
      const { chunks, engine } = createBlankWorld(0, 0);
      // Heavy granite wall to intercept the solar flare
      engine.applyRect(18, -15, 32, 15, Mat.GRANITE, true);
      engine.spawnSolarFlare(0, 0, 3, 0, 5, 2.0, 4);

      const { originX, originY, width, height } = chunks.getOrigin();
      const snap = new Uint8Array(width * height * 4);
      engine.overlaySnapshot(snap, originX, originY, width, height);
      const centerOff = ((0 - originY) * width + (0 - originX)) * 4;
      expect(snap[centerOff]).toBe(Mat.FIRE);
      expect(snap[centerOff + 3]).toBe(255);

      let exploded = false;
      for (let t = 0; t < 15; t++) {
        const events = engine.step();
        if (events.some((e) => e.kind === 'explosion')) {
          exploded = true;
        }
      }
      expect(exploded).toBe(true);
      // Center of granite wall should be carved/melted
      expect(getMat(chunks.getCell(20, 0))).not.toBe(Mat.GRANITE);
    }

    // 4. applyVoidRift: cleanly disintegrates granite & obsidian into AIR/SPACE_DUST with zero fire
    {
      const { chunks, engine } = createBlankWorld(0, 0);
      engine.applyRect(-12, -12, 12, 0, Mat.GRANITE, true);
      engine.applyRect(-12, 1, 12, 12, Mat.OBSIDIAN, true);
      engine.applyVoidRift(0, 0, 8, 20, 1);

      expect(getMat(chunks.getCell(0, 0))).toBe(Mat.AIR);
      expect(getMat(chunks.getCell(0, 4))).toBe(Mat.AIR);
      expect(countMatInRect(chunks, -12, -12, 12, 12, Mat.FIRE)).toBe(0);
      expect(countMatInRect(chunks, -12, -12, 12, 12, Mat.SPACE_DUST)).toBeGreaterThan(0);

      // Bedrock stays intact at low power/stage, and disintegrates at power >= 65 or stage >= 4
      engine.applyRect(-6, -6, 6, 6, Mat.BEDROCK, true);
      engine.applyVoidRift(0, 0, 4, 20, 1);
      expect(getMat(chunks.getCell(0, 0))).toBe(Mat.BEDROCK);

      engine.applyVoidRift(0, 0, 4, 70, 4);
      expect(getMat(chunks.getCell(0, 0))).toBe(Mat.AIR);
    }
  });

  it('fills full active window without chunk holes on crossing borders and enforces bedrock worldBorder', () => {
    const chunks = new ChunkManager(42, 3, () => {
      const cells = new Uint32Array(128 * 128);
      cells.fill(packCell(Mat.TOPSOIL, 20, 0));
      return cells;
    });
    chunks.setBorderChunks(2);
    chunks.updateCenter(0, 0, undefined, 49);
    expect(chunks.getActiveChunks().length).toBe(49);

    // Chunks outside [-2, 1] must be solid bedrock border walls
    expect(getMat(chunks.getCell(2 * 128 + 10, 10))).toBe(Mat.BEDROCK);
    expect(getMat(chunks.getCell(-3 * 128 + 10, 10))).toBe(Mat.BEDROCK);
    expect(getMat(chunks.getCell(10, 10))).toBe(Mat.TOPSOIL);

    // Stepping across chunk boundary keeps all 49 chunks populated (no blank holes)
    chunks.updateCenter(128 + 10, 0, undefined, 25);
    expect(chunks.getActiveChunks().length).toBe(49);
  });

  it('dissolves salt into conductive brine and boils brine back into salt residue', () => {
    const { chunks, engine } = createAmbientWorld(0, 0);

    // Sealed bedrock basin holding water and a salt pile at the bottom.
    engine.applyRect(-8, 12, 8, 12, Mat.BEDROCK, true);
    engine.applyRect(-8, 4, -8, 12, Mat.BEDROCK, true);
    engine.applyRect(8, 4, 8, 12, Mat.BEDROCK, true);
    for (let x = -7; x <= 7; x++) {
      chunks.setCell(x, 11, packCell(Mat.SALT, 20));
      chunks.setCell(x, 10, packCell(Mat.WATER, 20));
    }

    for (let t = 0; t < 40; t++) engine.step();

    const brine = countMatInRect(chunks, -7, 5, 7, 11, Mat.BRINE);
    expect(brine).toBeGreaterThan(0);

    // Brine is electrically conductive, unlike plain water.
    expect(MAT_ELECTRIC[Mat.BRINE]).toBeGreaterThan(MAT_ELECTRIC[Mat.WATER]);

    // Boiling brine leaves salt residue behind instead of vanishing.
    for (let x = -7; x <= 7; x++) {
      chunks.setCell(x, 10, packCell(Mat.BRINE, 140));
    }
    for (let t = 0; t < 10; t++) engine.step();
    expect(countMatInRect(chunks, -7, 5, 7, 11, Mat.SALT)).toBeGreaterThan(0);
  });

  it('grows lumen crystal where brine meets quartz, and it emits light', () => {
    expect(MAT_EMISSIVE[Mat.LUMEN_CRYSTAL]).toBeGreaterThan(0.5);

    const { chunks, engine } = createAmbientWorld(0, 0);
    // Sealed cuvette so the brine cannot flow off the quartz shelf.
    engine.applyRect(-6, 8, 6, 8, Mat.BEDROCK, true);
    engine.applyRect(-6, 4, -6, 8, Mat.BEDROCK, true);
    engine.applyRect(6, 4, 6, 8, Mat.BEDROCK, true);
    for (let x = -5; x <= 5; x++) {
      chunks.setCell(x, 7, packCell(Mat.QUARTZ, 20));
      chunks.setCell(x, 6, packCell(Mat.BRINE, 20));
    }

    for (let t = 0; t < 200; t++) engine.step();

    expect(countMatInRect(chunks, -6, 4, 6, 8, Mat.LUMEN_CRYSTAL)).toBeGreaterThan(0);
  });

  it('treats dense rock and metal as heat sinks that resist temperature change', () => {
    // Volumetric heat capacity is derived from density, so rock outranks water, and
    // water outranks air. This is what makes obsidian crusts and geothermal pockets persist.
    expect(MAT_HEAT_CAPACITY[Mat.GRANITE]).toBeGreaterThan(MAT_HEAT_CAPACITY[Mat.WATER]);
    expect(MAT_HEAT_CAPACITY[Mat.WATER]).toBeGreaterThan(MAT_HEAT_CAPACITY[Mat.AIR]);
    expect(MAT_HEAT_CAPACITY[Mat.IRON]).toBeGreaterThan(MAT_HEAT_CAPACITY[Mat.GRANITE]);

    // Two identical hot blocks against the same cold sink: the high-capacity one stays hotter.
    const heatSoak = (block: Mat): number => {
      const { chunks, engine } = createAmbientWorld(0, 0);
      engine.applyRect(-10, 8, 10, 8, Mat.BEDROCK, true);
      for (let y = 4; y < 8; y++) {
        for (let x = -6; x <= 6; x++) {
          chunks.setCell(x, y, packCell(block, 400));
        }
      }
      for (let t = 0; t < 20; t++) engine.step();
      return getTempC(chunks.getCell(0, 6));
    };

    expect(heatSoak(Mat.IRON)).toBeGreaterThan(heatSoak(Mat.WATER));
  });
});

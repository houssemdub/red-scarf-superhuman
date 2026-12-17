import {
  CHUNK_CELLS,
  CHUNK_MASK,
  CHUNK_SHIFT,
  CHUNK_SIZE,
  MIN_TEMP_C,
  MAX_TEMP_C,
  TEMP_MASK,
  TEMP_SHIFT,
  encodeTempByte,
  packCell,
} from './cell.ts';
import {
  MAT_EMISSIVE,
  MAT_LUT_DATA,
  MAT_STATE,
  Mat,
  StateKind,
} from './materials.ts';
import { decodeChunk, encodeChunk } from './rle.ts';
import { Y_CAVES_START, Y_EXOSPHERE, Y_SEA_LEVEL } from '../types.ts';
import type { WorldGenConfig } from '../types.ts';
import { generateChunk } from '../world/worldGen.ts';

export interface Chunk {
  cx: number;
  cy: number;
  key: string;
  cells: Uint32Array;
  dirty: boolean;
  modified: boolean;
  /** Tick at which any cell in this chunk last changed value. Drives chunk sleeping. */
  lastChangeTick: number;
  /** Count of non-AIR cells, so an all-air chunk can be skipped without scanning it. */
  nonAirCount: number;
  /**
   * Count of cells that can change on their own: powders, liquids, gases, energy, and
   * embers. A chunk with none of these is inert terrain and may sleep; any dynamic cell
   * keeps its chunk awake so no stochastic or drifting rule is skipped.
   */
  dynamicCount: number;
}

export type ChunkGeneratorFn = (
  seed: number,
  cx: number,
  cy: number,
  config?: Partial<WorldGenConfig>
) => Uint32Array;

/** Rectangle in window-local cell coordinates used for dirty-rectangle snapshot uploads. */
export interface SnapshotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Precomputed lookup tables for zero-overhead RGBA8 snapshot packing
const TEMP_RAW_TO_BYTE = new Uint8Array(65536);
for (let raw = 0; raw < 65536; raw++) {
  const tempC = raw * 0.1 + MIN_TEMP_C;
  TEMP_RAW_TO_BYTE[raw] = encodeTempByte(tempC);
}

const MAT_EMISSIVE_255 = new Uint8Array(256);
const MAT_SKY_ATTEN = new Uint8Array(256);
const MAT_BLEED_DECAY = new Uint8Array(256);

for (let id = 0; id < 256; id++) {
  MAT_EMISSIVE_255[id] = Math.min(255, Math.round(MAT_EMISSIVE[id] * 255));
  const st = MAT_STATE[id];
  if (id === Mat.AIR) {
    MAT_SKY_ATTEN[id] = 0;
    MAT_BLEED_DECAY[id] = 18;
  } else if (st === StateKind.GAS || st === StateKind.ENERGY) {
    MAT_SKY_ATTEN[id] = id === Mat.CLOUD || id === Mat.SMOKE ? 3 : 0;
    MAT_BLEED_DECAY[id] = 20;
  } else if (id === Mat.WATER || id === Mat.BRINE) {
    MAT_SKY_ATTEN[id] = 3;
    MAT_BLEED_DECAY[id] = 24;
  } else if (id === Mat.GLASS || id === Mat.ICE || id === Mat.QUARTZ || id === Mat.COMET_ICE) {
    MAT_SKY_ATTEN[id] = 4;
    MAT_BLEED_DECAY[id] = 24;
  } else if (id === Mat.LUMEN_CRYSTAL) {
    // Living light: barely dims sky, and carries a glow further than any other solid.
    MAT_SKY_ATTEN[id] = 4;
    MAT_BLEED_DECAY[id] = 20;
  } else if (id === Mat.LEAVES || id === Mat.VINE || id === Mat.WILDFLOWER || id === Mat.KELP) {
    MAT_SKY_ATTEN[id] = 14;
    MAT_BLEED_DECAY[id] = 32;
  } else if (st === StateKind.LIQUID) {
    MAT_SKY_ATTEN[id] = 20;
    MAT_BLEED_DECAY[id] = 38;
  } else {
    MAT_SKY_ATTEN[id] = 44;
    MAT_BLEED_DECAY[id] = 52;
  }
}

const HOT_GLOW_RAW_START = Math.round((450 - MIN_TEMP_C) * 10);
const HOT_GLOW_RAW_MAX = Math.round((MAX_TEMP_C - MIN_TEMP_C) * 10);

const MAT_HEX_COLORS: string[] = new Array(256);
for (let id = 0; id < 256; id++) {
  const o = id * 4;
  const r = MAT_LUT_DATA[o].toString(16).padStart(2, '0');
  const g = MAT_LUT_DATA[o + 1].toString(16).padStart(2, '0');
  const b = MAT_LUT_DATA[o + 2].toString(16).padStart(2, '0');
  MAT_HEX_COLORS[id] = `#${r}${g}${b}`;
}

const SAMPLE_MAT_COUNTS = new Uint16Array(256);

export function getSpiralChunkOrder(
  centerCx: number,
  centerCy: number,
  radius: number
): Array<{ cx: number; cy: number }> {
  const rMax = Math.max(0, Math.floor(radius));
  const out: Array<{ cx: number; cy: number }> = [{ cx: centerCx, cy: centerCy }];
  for (let r = 1; r <= rMax; r++) {
    // Top edge: center-top to top-right
    for (let dx = 0; dx <= r; dx++) {
      out.push({ cx: centerCx + dx, cy: centerCy - r });
    }
    // Right edge: top+1 to bottom
    for (let dy = -r + 1; dy <= r; dy++) {
      out.push({ cx: centerCx + r, cy: centerCy + dy });
    }
    // Bottom edge: right-1 to left
    for (let dx = r - 1; dx >= -r; dx--) {
      out.push({ cx: centerCx + dx, cy: centerCy + r });
    }
    // Left edge: bottom-1 to top
    for (let dy = r - 1; dy >= -r; dy--) {
      out.push({ cx: centerCx - r, cy: centerCy + dy });
    }
    // Remaining top edge: left+1 to center-1
    for (let dx = -r + 1; dx < 0; dx++) {
      out.push({ cx: centerCx + dx, cy: centerCy - r });
    }
  }
  return out;
}

export function chunkRepresentativeColor(cells: Uint32Array, cy = 0): string {
  SAMPLE_MAT_COUNTS.fill(0);
  let bestMat = 0;
  let bestCount = 0;
  const len = cells.length;

  for (let i = 0; i < len; i += 16) {
    const mat = cells[i] & 0xff;
    if (mat === Mat.AIR) continue;
    const next = SAMPLE_MAT_COUNTS[mat] + 1;
    SAMPLE_MAT_COUNTS[mat] = next;
    if (next > bestCount) {
      bestCount = next;
      bestMat = mat;
    }
  }

  if (bestCount === 0) {
    const worldY = cy * CHUNK_SIZE + (CHUNK_SIZE >> 1);
    if (worldY <= Y_EXOSPHERE) return '#0c1020';
    if (worldY >= Y_CAVES_START) return '#1b1d26';
    return '#263c5e';
  }

  return MAT_HEX_COLORS[bestMat];
}

function makeKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

/** Counts cells that are not AIR, used to skip all-air chunks entirely. */
function countNonAir(cells: Uint32Array): number {
  let n = 0;
  for (let i = 0; i < cells.length; i++) {
    if ((cells[i] & 0xff) !== Mat.AIR) n++;
  }
  return n;
}

/** True for materials whose cells can change without external help. */
const MAT_DYNAMIC = new Uint8Array(256);
for (let id = 0; id < 256; id++) {
  const st = MAT_STATE[id];
  MAT_DYNAMIC[id] =
    st === StateKind.POWDER || st === StateKind.LIQUID || st === StateKind.GAS || st === StateKind.ENERGY
      ? 1
      : id === Mat.EMBER
        ? 1
        : 0;
}

/** Counts cells that are dynamic, used to decide whether a chunk may sleep. */
function countDynamic(cells: Uint32Array): number {
  let n = 0;
  for (let i = 0; i < cells.length; i++) {
    if (MAT_DYNAMIC[cells[i] & 0xff] === 1) n++;
  }
  return n;
}

export class ChunkManager {
  private seed = 1337;
  private radius: 1 | 2 | 3 | 4 | 5 = 3;
  private side = 5;
  private centerCx = Number.NaN;
  private centerCy = Number.NaN;
  private originX = 0;
  private originY = 0;
  private width = 5 * CHUNK_SIZE;
  private height = 5 * CHUNK_SIZE;

  private readonly chunks = new Map<string, Chunk>();
  private grid: (Chunk | null)[] = new Array(25).fill(null);
  private readonly sessionCache = new Map<string, Uint8Array>();
  private readonly sessionColors = new Map<string, string>();
  private readonly generator: ChunkGeneratorFn;
  private worldGenConfig: Partial<WorldGenConfig> = {};

  // Reusable lighting scratch buffers (zero per-frame allocations)
  private colLight = new Uint16Array(5 * CHUNK_SIZE);
  private lightBuf = new Uint8Array(5 * CHUNK_SIZE * 5 * CHUNK_SIZE);
  /**
   * Per-cell light decay, collected during the pack pass. Reading `out[idx << 2]` in the
   * bleed passes means a strided walk over the 4-byte RGBA buffer (~8 MB at radius 5);
   * a compact sequential byte array here is dramatically more cache friendly.
   */
  private decayBuf = new Uint8Array(5 * CHUNK_SIZE * 5 * CHUNK_SIZE);
  /** Downward bleed accumulation, merged with the upward pass to get final light. */
  private downBuf = new Uint8Array(5 * CHUNK_SIZE * 5 * CHUNK_SIZE);

  // Dirty-rectangle snapshot state: which cells changed since the previous pack
  private dirtyRect: SnapshotRect = { x: 0, y: 0, w: 0, h: 0 };
  private forceFullPack = true;
  private lastSkyKey = Number.NaN;
  private lastOriginX = Number.NaN;
  private lastOriginY = Number.NaN;
  /** Coarse time-of-day bucket; a change re-baselines every column's sky light. */
  private skyKey = 0;

  constructor(seed = 1337, radius: 1 | 2 | 3 | 4 | 5 = 3, generator: ChunkGeneratorFn = generateChunk) {
    this.seed = seed;
    this.generator = generator;
    this.setRadius(radius);
  }

  private borderChunks = 0;
  private bedrockChunk: Uint32Array | null = null;

  /** World border half-width in chunks (0 = infinite). Chunks outside become solid bedrock walls. */
  setBorderChunks(n: number): void {
    const next = Math.max(0, Math.floor(n));
    if (next === this.borderChunks) return;
    this.borderChunks = next;
    // Evict/regenerate any chunks outside or at the new border so border updates apply cleanly
    if (next > 0) {
      for (const [key, chunk] of this.chunks) {
        if (chunk.cx < -next || chunk.cx >= next) {
          this.chunks.delete(key);
        }
      }
      for (const key of this.sessionCache.keys()) {
        const comma = key.indexOf(',');
        const cx = Number(key.slice(0, comma));
        if (cx < -next || cx >= next) {
          this.sessionCache.delete(key);
          this.sessionColors.delete(key);
        }
      }
      if (!Number.isNaN(this.centerCx) && !Number.isNaN(this.centerCy)) {
        const minCx = this.centerCx - this.radius;
        const maxCx = this.centerCx + this.radius;
        const minCy = this.centerCy - this.radius;
        const maxCy = this.centerCy + this.radius;
        this.rebuildGrid(minCx, maxCx, minCy, maxCy);
      }
    }
  }

  setWorldGenConfig(config: Partial<WorldGenConfig>): void {
    this.worldGenConfig = { ...config };
    if (typeof config.seed === 'number' && Number.isFinite(config.seed)) {
      this.seed = config.seed | 0;
    }
  }

  private generateOrBorder(cx: number, cy: number): Uint32Array {
    const n = this.borderChunks;
    if (n > 0 && (cx < -n || cx >= n)) {
      if (!this.bedrockChunk) {
        this.bedrockChunk = new Uint32Array(CHUNK_CELLS).fill(packCell(Mat.BEDROCK, 20, 0));
      }
      return this.bedrockChunk.slice();
    }
    return this.generator(this.seed, cx, cy, this.worldGenConfig);
  }

  getSeed(): number {
    return this.seed;
  }

  getRadius(): 1 | 2 | 3 | 4 | 5 {
    return this.radius;
  }

  clearSessionCache(): void {
    this.sessionCache.clear();
    this.sessionColors.clear();
  }

  getSessionCacheSize(): number {
    return this.sessionCache.size;
  }

  isChunkCachedOrLoaded(cx: number, cy: number): boolean {
    const key = makeKey(cx, cy);
    return this.chunks.has(key) || this.sessionCache.has(key);
  }

  setSeed(seed: number): void {
    this.seed = seed;
    this.chunks.clear();
    this.clearSessionCache();
    this.grid.fill(null);
    this.centerCx = Number.NaN;
    this.centerCy = Number.NaN;
  }

  setRadius(radius: 1 | 2 | 3 | 4 | 5): void {
    this.radius = radius;
    this.side = radius * 2 + 1;
    this.width = this.side * CHUNK_SIZE;
    this.height = this.side * CHUNK_SIZE;
    this.grid = new Array<Chunk | null>(this.side * this.side).fill(null);
    if (this.colLight.length !== this.width) {
      this.colLight = new Uint16Array(this.width);
    }
    if (this.lightBuf.length !== this.width * this.height) {
      this.lightBuf = new Uint8Array(this.width * this.height);
    }
    if (this.decayBuf.length !== this.width * this.height) {
      this.decayBuf = new Uint8Array(this.width * this.height);
    }
    if (this.downBuf.length !== this.width * this.height) {
      this.downBuf = new Uint8Array(this.width * this.height);
    }
    if (!Number.isNaN(this.centerCx)) {
      const cx = this.centerCx;
      const cy = this.centerCy;
      this.centerCx = Number.NaN;
      this.centerCy = Number.NaN;
      this.updateCenter(cx * CHUNK_SIZE + CHUNK_SIZE * 0.5, cy * CHUNK_SIZE + CHUNK_SIZE * 0.5);
    }
  }

  private evictOutsideWindow(
    minCx: number,
    maxCx: number,
    minCy: number,
    maxCy: number,
    _storage?: unknown
  ): void {
    for (const [key, chunk] of this.chunks) {
      if (chunk.cx < minCx || chunk.cx > maxCx || chunk.cy < minCy || chunk.cy > maxCy) {
        this.chunks.delete(key);
        const encoded = encodeChunk(chunk.cells);
        this.sessionCache.set(key, encoded);
        this.sessionColors.set(key, chunkRepresentativeColor(chunk.cells, chunk.cy));
      }
    }
  }

  private rebuildGrid(minCx: number, maxCx: number, minCy: number, maxCy: number): void {
    let gIdx = 0;
    for (let gy = minCy; gy <= maxCy; gy++) {
      for (let gx = minCx; gx <= maxCx; gx++) {
        this.grid[gIdx++] = this.chunks.get(makeKey(gx, gy)) ?? null;
      }
    }
  }

  beginCenterWindow(
    centerX: number,
    centerY: number,
    _storage?: unknown
  ): { centerCx: number; centerCy: number; order: Array<{ cx: number; cy: number }> } {
    const cx = Math.floor(centerX) >> CHUNK_SHIFT;
    const cy = Math.floor(centerY) >> CHUNK_SHIFT;

    this.centerCx = cx;
    this.centerCy = cy;
    const minCx = cx - this.radius;
    const maxCx = cx + this.radius;
    const minCy = cy - this.radius;
    const maxCy = cy + this.radius;

    this.originX = minCx * CHUNK_SIZE;
    this.originY = minCy * CHUNK_SIZE;

    this.evictOutsideWindow(minCx, maxCx, minCy, maxCy);
    this.rebuildGrid(minCx, maxCx, minCy, maxCy);

    return {
      centerCx: cx,
      centerCy: cy,
      order: getSpiralChunkOrder(cx, cy, this.radius),
    };
  }

  loadSingleChunk(
    cx: number,
    cy: number,
    _storage?: unknown
  ): { loaded: boolean; color: string } {
    const key = makeKey(cx, cy);
    let chunk = this.chunks.get(key);
    let loaded = false;

    if (!chunk) {
      const cached = this.sessionCache.get(key);
      let cells: Uint32Array;
      let restored = false;

      if (cached) {
        cells = decodeChunk(cached);
        this.sessionCache.delete(key);
        restored = true;
      } else {
        cells = this.generateOrBorder(cx, cy);
        loaded = true;
      }

      const nextChunk: Chunk = {
        cx,
        cy,
        key,
        cells: cells.length === CHUNK_CELLS ? cells : new Uint32Array(CHUNK_CELLS),
        dirty: true,
        modified: restored,
        // Freshly streamed chunks must simulate on arrival, not sleep until touched.
        lastChangeTick: this.simTick,
        nonAirCount: 0,
        dynamicCount: 0,
      };
      nextChunk.nonAirCount = countNonAir(nextChunk.cells);
      nextChunk.dynamicCount = countDynamic(nextChunk.cells);
      this.chunks.set(key, nextChunk);
      chunk = nextChunk;
    }

    if (!Number.isNaN(this.centerCx) && !Number.isNaN(this.centerCy)) {
      const gx = cx - (this.centerCx - this.radius);
      const gy = cy - (this.centerCy - this.radius);
      if (gx >= 0 && gy >= 0 && gx < this.side && gy < this.side) {
        this.grid[gy * this.side + gx] = chunk;
      }
    }

    const color = chunkRepresentativeColor(chunk.cells, cy);
    this.sessionColors.set(key, color);

    return {
      loaded,
      color,
    };
  }

  prewarmChunk(cx: number, cy: number): { loaded: boolean; color: string } {
    const inActiveWindow =
      !Number.isNaN(this.centerCx) &&
      !Number.isNaN(this.centerCy) &&
      cx >= this.centerCx - this.radius &&
      cx <= this.centerCx + this.radius &&
      cy >= this.centerCy - this.radius &&
      cy <= this.centerCy + this.radius;

    if (inActiveWindow) {
      return this.loadSingleChunk(cx, cy);
    }

    const key = makeKey(cx, cy);
    const active = this.chunks.get(key);
    if (active) {
      const color = chunkRepresentativeColor(active.cells, cy);
      this.sessionColors.set(key, color);
      return { loaded: false, color };
    }

    const cached = this.sessionCache.get(key);
    if (cached) {
      let color = this.sessionColors.get(key);
      if (!color) {
        const decoded = decodeChunk(cached);
        color = chunkRepresentativeColor(decoded, cy);
        this.sessionColors.set(key, color);
      }
      return { loaded: false, color };
    }

    const raw = this.generateOrBorder(cx, cy);
    const cells = raw.length === CHUNK_CELLS ? raw : new Uint32Array(CHUNK_CELLS);
    const color = chunkRepresentativeColor(cells, cy);
    this.sessionCache.set(key, encodeChunk(cells));
    this.sessionColors.set(key, color);
    return { loaded: true, color };
  }

  updateCenter(
    centerX: number,
    centerY: number,
    _storage?: unknown,
    maxNewPerCall = 25
  ): number {
    const cx = Math.floor(centerX) >> CHUNK_SHIFT;
    const cy = Math.floor(centerY) >> CHUNK_SHIFT;
    const targetCount = this.side * this.side;

    if (cx === this.centerCx && cy === this.centerCy && this.chunks.size === targetCount) {
      return 0;
    }

    if (cx !== this.centerCx || cy !== this.centerCy) {
      this.beginCenterWindow(centerX, centerY);
    }

    if (this.chunks.size >= targetCount || maxNewPerCall <= 0) {
      return 0;
    }

    const order = getSpiralChunkOrder(cx, cy, this.radius);
    let generated = 0;
    for (let i = 0; i < order.length; i++) {
      const coord = order[i];
      const key = makeKey(coord.cx, coord.cy);
      if (this.chunks.has(key)) continue;
      // Cached session chunks restore synchronously in <0.05ms without counting against generation cap
      if (!this.sessionCache.has(key) && generated >= maxNewPerCall) continue;
      const res = this.loadSingleChunk(coord.cx, coord.cy);
      if (res.loaded) generated++;
    }
    return generated;
  }

  isInBounds(wx: number, wy: number): boolean {
    const lx = wx - this.originX;
    const ly = wy - this.originY;
    return lx >= 0 && ly >= 0 && lx < this.width && ly < this.height;
  }

  getCell(wx: number, wy: number): number {
    const lx = wx - this.originX;
    const ly = wy - this.originY;
    if (lx < 0 || ly < 0 || lx >= this.width || ly >= this.height) return 0;
    const chunk = this.grid[(ly >>> CHUNK_SHIFT) * this.side + (lx >>> CHUNK_SHIFT)];
    if (!chunk) return 0;
    return chunk.cells[((ly & CHUNK_MASK) << CHUNK_SHIFT) | (lx & CHUNK_MASK)];
  }

  setCell(wx: number, wy: number, val: number): boolean {
    const lx = wx - this.originX;
    const ly = wy - this.originY;
    if (lx < 0 || ly < 0 || lx >= this.width || ly >= this.height) return false;
    const chunk = this.grid[(ly >>> CHUNK_SHIFT) * this.side + (lx >>> CHUNK_SHIFT)];
    if (!chunk) return false;
    const idx = ((ly & CHUNK_MASK) << CHUNK_SHIFT) | (lx & CHUNK_MASK);
    const uval = val >>> 0;
    const prev = chunk.cells[idx];
    if (prev !== uval) {
      chunk.cells[idx] = uval;
      chunk.dirty = true;
      chunk.modified = true;
      chunk.lastChangeTick = this.simTick;
      const wasAir = (prev & 0xff) === Mat.AIR;
      const isAir = (uval & 0xff) === Mat.AIR;
      if (wasAir !== isAir) {
        chunk.nonAirCount += isAir ? -1 : 1;
      }
      const wasDynamic = MAT_DYNAMIC[prev & 0xff] === 1;
      const isDynamic = MAT_DYNAMIC[uval & 0xff] === 1;
      if (wasDynamic !== isDynamic) {
        chunk.dynamicCount += isDynamic ? 1 : -1;
      }
    }
    return true;
  }

  /** Current simulation tick, used to stamp chunk activity for sleep tracking. */
  simTick = 0;

  /**
   * Reusable mask of chunks that changed recently, indexed by grid slot.
   * A chunk is considered awake when it, or an edge-adjacent neighbour, changed
   * within the last `wakeWindow` ticks. Heat and electricity cross chunk borders,
   * so neighbours must keep each other awake.
   */
  private wakeMask = new Uint8Array(25 * 4);
  /**
   * How many ticks a chunk stays awake after it (or a neighbour) changes.
   * Must be >= 4: structural collapse only evaluates every 4th tick, and a changed
   * chunk must remain awake long enough to be re-evaluated on the next collapse tick.
   * Any 5 consecutive ticks contain a tick where `tick & 3 === 0`, so window 4 guarantees
   * that one evaluation happens strictly after the change.
   */
  private wakeWindow = 4;

  /**
   * Recomputes the awake mask, indexed `gy * side + gx`; 1 means the chunk must be
   * scanned this tick. A chunk stays awake when it holds dynamic cells, or when it or
   * an edge-adjacent neighbour changed recently (heat and electricity cross borders).
   */
  computeWakeMask(): Uint8Array {
    const side = this.side;
    const need = side * side;
    if (this.wakeMask.length < need) this.wakeMask = new Uint8Array(need);
    const mask = this.wakeMask;
    const tick = this.simTick;
    const window = this.wakeWindow;

    for (let gy = 0; gy < side; gy++) {
      for (let gx = 0; gx < side; gx++) {
        const slot = gy * side + gx;
        const self = this.grid[slot];
        if (!self || self.nonAirCount === 0) {
          mask[slot] = 0;
          continue;
        }
        // Dynamic matter (powder, liquid, gas, energy, embers) always simulates.
        if (self.dynamicCount > 0) {
          mask[slot] = 1;
          continue;
        }
        // Inert terrain only simulates while energy is still flowing through it.
        let awake = 0;
        for (let dy = -1; dy <= 1 && awake === 0; dy++) {
          const ny = gy + dy;
          if (ny < 0 || ny >= side) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx;
            if (nx < 0 || nx >= side) continue;
            const n = this.grid[ny * side + nx];
            if (n && n.nonAirCount > 0 && tick - n.lastChangeTick <= window) {
              awake = 1;
              break;
            }
          }
        }
        mask[slot] = awake;
      }
    }
    return mask;
  }

  getOrigin(): { originX: number; originY: number; width: number; height: number } {
    return {
      originX: this.originX,
      originY: this.originY,
      width: this.width,
      height: this.height,
    };
  }

  /** Local (within full origin window) rectangle that physics simulates: central 5x5 chunks max. */
  getSimBounds(): { x0: number; y0: number; x1: number; y1: number } {
    const simR = Math.min(2, this.radius);
    const off = (this.radius - simR) * CHUNK_SIZE;
    const span = (simR * 2 + 1) * CHUNK_SIZE;
    return { x0: off, y0: off, x1: off + span, y1: off + span };
  }

  getActiveChunks(): Chunk[] {
    return Array.from(this.chunks.values());
  }

  /** Loaded chunk count without allocating an array (hot per-frame path). */
  getActiveChunkCount(): number {
    return this.chunks.size;
  }

  /** Grid width in chunks (window is always square). */
  getSide(): number {
    return this.side;
  }


  /**
   * Packs the active chunk window into an RGBA8 snapshot buffer:
   *   R = mat (0..255)
   *   G = encodeTempByte(tempC)
   *   B = (variant << 6) | (state << 3) | flow
   *   A = lightByte (vertical sky penetration + emissive/thermal boost + local light bleed)
   *
   * Only the dirty rectangle (plus any caller-supplied overlay rectangle) is repacked.
   * Light bleed is bounded by `LIGHT_BLEED_RADIUS`, so the padded dirty rectangle fully
   * contains every cell whose light can change. The whole window is repacked only when the
   * origin/sky baseline moves or when a full refresh was requested.
   */
  packSnapshot(out: Uint8Array, timeOfDay: number, extraRect?: SnapshotRect): void {
    const width = this.width;
    const height = this.height;
    const side = this.side;
    const grid = this.grid;
    const colLight = this.colLight;
    const lightBuf = this.lightBuf;
    const decayBuf = this.decayBuf;

    // Sky daylight factor: 0.5 = noon (1.0), 0.0/1.0 = midnight (moonlight floor 0.24)
    const wrapped = ((timeOfDay % 1) + 1) % 1;
    // Quantised sun angle: a visible step re-baselines every column's light.
    this.skyKey = Math.round(wrapped * 256);

    const dirty = this.computeDirtyRect();
    let x0 = dirty.x;
    let y0 = dirty.y;
    let x1 = dirty.x + dirty.w;
    let y1 = dirty.y + dirty.h;

    if (extraRect && extraRect.w > 0 && extraRect.h > 0) {
      const ex1 = extraRect.x + extraRect.w;
      const ey1 = extraRect.y + extraRect.h;
      if (x1 <= x0 || y1 <= y0) {
        x0 = extraRect.x;
        y0 = extraRect.y;
        x1 = ex1;
        y1 = ey1;
      } else {
        if (extraRect.x < x0) x0 = extraRect.x;
        if (extraRect.y < y0) y0 = extraRect.y;
        if (ex1 > x1) x1 = ex1;
        if (ey1 > y1) y1 = ey1;
      }
    }

    if (x0 < 0) x0 = 0;
    if (y0 < 0) y0 = 0;
    if (x1 > width) x1 = width;
    if (y1 > height) y1 = height;
    if (x1 <= x0 || y1 <= y0) {
      this.dirtyRect = { x: 0, y: 0, w: 0, h: 0 };
      return;
    }
    this.dirtyRect = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };

    const dayFactor = 0.5 - 0.5 * Math.cos(wrapped * Math.PI * 2);
    let skyStart = (0.24 + 0.76 * dayFactor) * 255;

    // Attenuate top-of-viewport sky light when camera is deep underground
    if (this.originY > Y_SEA_LEVEL) {
      const depthNorm = Math.min(1, (this.originY - Y_SEA_LEVEL) / (Y_CAVES_START - Y_SEA_LEVEL));
      skyStart *= Math.max(0.05, 1 - depthNorm * 0.95);
    }

    const startLightInt = Math.round(skyStart);

    // Baseline every rect column at the top of the rect by walking the rows above it.
    // For a full-window pack y0 is 0, so this loop costs nothing.
    for (let lx = x0; lx < x1; lx++) colLight[lx] = startLightInt;
    for (let ly = 0; ly < y0; ly++) {
      const chunkRow = (ly >>> CHUNK_SHIFT) * side;
      const cellRowOffset = (ly & CHUNK_MASK) << CHUNK_SHIFT;
      for (let lx = x0; lx < x1; lx++) {
        const chunk = grid[chunkRow + (lx >>> CHUNK_SHIFT)];
        if (!chunk) continue;
        const mat = chunk.cells[cellRowOffset | (lx & CHUNK_MASK)] & 0xff;
        const atten = MAT_SKY_ATTEN[mat];
        if (atten > 0) {
          const cur = colLight[lx];
          colLight[lx] = cur > atten ? cur - atten : 0;
        }
      }
    }

    // Pass 1: pack R, G, B and the seed light (sky penetration + emissive) per rect cell.
    for (let ly = y0; ly < y1; ly++) {
      const rowBase = ly * width;
      const chunkRow = (ly >>> CHUNK_SHIFT) * side;
      const cellRowOffset = (ly & CHUNK_MASK) << CHUNK_SHIFT;
      for (let lx = x0; lx < x1; lx++) {
        const idx = rowBase + lx;
        const oIdx = idx << 2;
        const chunk = grid[chunkRow + (lx >>> CHUNK_SHIFT)];
        if (!chunk) {
          out[oIdx] = Mat.AIR;
          out[oIdx + 1] = 0;
          out[oIdx + 2] = 0;
          lightBuf[idx] = colLight[lx];
          decayBuf[idx] = MAT_BLEED_DECAY[Mat.AIR];
          continue;
        }

        const cell = chunk.cells[cellRowOffset | (lx & CHUNK_MASK)];
        const mat = cell & 0xff;
        const tempRaw = (cell >>> TEMP_SHIFT) & TEMP_MASK;

        out[oIdx] = mat;
        out[oIdx + 1] = TEMP_RAW_TO_BYTE[tempRaw];
        out[oIdx + 2] =
          ((cell >>> 30) << 6) | (((cell >>> 27) & 7) << 3) | ((cell >>> 25) & 3);

        // Sky column attenuation
        let cLight = colLight[lx];
        const atten = MAT_SKY_ATTEN[mat];
        if (atten > 0) {
          cLight = cLight > atten ? cLight - atten : 0;
          colLight[lx] = cLight;
        }

        // Material emissive + thermal blackbody glow above 450C
        let emissive = MAT_EMISSIVE_255[mat];
        if (tempRaw > HOT_GLOW_RAW_START && mat !== Mat.AIR) {
          const hot = ((tempRaw - HOT_GLOW_RAW_START) * 220) / (HOT_GLOW_RAW_MAX - HOT_GLOW_RAW_START);
          if (hot > emissive) emissive = hot > 255 ? 255 : hot | 0;
        }

        lightBuf[idx] = cLight > emissive ? cLight : emissive;
        decayBuf[idx] = MAT_BLEED_DECAY[mat];
      }
    }

    // Pass 2: horizontal two-way bleed within the rect.
    for (let y = y0; y < y1; y++) {
      const rowBase = y * width;
      let carry = lightBuf[rowBase + x0];
      for (let x = x0 + 1; x < x1; x++) {
        const idx = rowBase + x;
        const decay = decayBuf[idx];
        carry = carry > decay ? carry - decay : 0;
        const cur = lightBuf[idx];
        if (carry > cur) lightBuf[idx] = carry;
        else carry = cur;
      }
      carry = lightBuf[rowBase + x1 - 1];
      for (let x = x1 - 2; x >= x0; x--) {
        const idx = rowBase + x;
        const decay = decayBuf[idx];
        carry = carry > decay ? carry - decay : 0;
        const cur = lightBuf[idx];
        if (carry > cur) lightBuf[idx] = carry;
        else carry = cur;
      }
    }

    // Pass 3: vertical two-way bleed, then write the final A channel. Both directions
    // matter: rising light lifts cave floors, descending light falls from glowing ceilings.
    const downBuf = this.downBuf;
    const seedRow = y0 * width;
    for (let x = x0; x < x1; x++) {
      downBuf[seedRow + x] = lightBuf[seedRow + x];
    }
    for (let y = y0 + 1; y < y1; y++) {
      const rowBase = y * width;
      const aboveBase = rowBase - width;
      for (let x = x0; x < x1; x++) {
        const idx = rowBase + x;
        const above = downBuf[aboveBase + x];
        const decay = decayBuf[idx];
        const bled = above > decay ? above - decay : 0;
        const cur = lightBuf[idx];
        downBuf[idx] = bled > cur ? bled : cur;
      }
    }

    const lastRow = (y1 - 1) * width;
    for (let x = x0; x < x1; x++) {
      const idx = lastRow + x;
      const finalLight = lightBuf[idx] > downBuf[idx] ? lightBuf[idx] : downBuf[idx];
      lightBuf[idx] = finalLight;
      out[(idx << 2) + 3] = finalLight;
    }
    for (let y = y1 - 2; y >= y0; y--) {
      const rowBase = y * width;
      const belowBase = rowBase + width;
      for (let x = x0; x < x1; x++) {
        const idx = rowBase + x;
        const below = lightBuf[belowBase + x];
        const decay = decayBuf[idx];
        const bled = below > decay ? below - decay : 0;
        const cur = lightBuf[idx];
        const up = bled > cur ? bled : cur;
        const finalLight = up > downBuf[idx] ? up : downBuf[idx];
        lightBuf[idx] = finalLight;
        out[(idx << 2) + 3] = finalLight;
      }
    }

    // Consumed: the next snapshot only reports what changes after this frame.
    for (let i = 0; i < grid.length; i++) {
      const chunk = grid[i];
      if (chunk) {
        chunk.dirty = false;
      }
    }
  }

  /** Cell rectangle that changed since the previous pack, in window-local coordinates. */
  getDirtyRect(): SnapshotRect {
    return this.dirtyRect;
  }

  /**
   * Half-width, in cells, added around changed chunks when reporting the dirty rectangle.
   * Light reaches ~15 cells from a source at the dimmest bleed decay (255 / 18), so 16
   * keeps the reported rectangle conservative for the uploader.
   */
  private static readonly LIGHT_BLEED_RADIUS = 16;

  /**
   * Bounding rectangle of every cell that changed since the last pack, padded by the
   * light-bleed radius. Returns the whole window whenever the sky or window origin moved
   * (every column's lighting baseline changed), or when a full refresh was requested.
   */
  private computeDirtyRect(): SnapshotRect {
    const { originX, originY } = this.getOrigin();
    const skyKey = this.skyKey;
    if (
      this.forceFullPack ||
      skyKey !== this.lastSkyKey ||
      originX !== this.lastOriginX ||
      originY !== this.lastOriginY
    ) {
      this.forceFullPack = false;
      this.lastSkyKey = skyKey;
      this.lastOriginX = originX;
      this.lastOriginY = originY;
      return { x: 0, y: 0, w: this.width, h: this.height };
    }

    const side = this.side;
    let minCx = side;
    let minCy = side;
    let maxCx = -1;
    let maxCy = -1;

    for (let gy = 0; gy < side; gy++) {
      for (let gx = 0; gx < side; gx++) {
        const chunk = this.grid[gy * side + gx];
        // A missing chunk changes what the full pack writes, so it counts as dirty.
        if (!chunk || chunk.dirty) {
          if (gx < minCx) minCx = gx;
          if (gx > maxCx) maxCx = gx;
          if (gy < minCy) minCy = gy;
          if (gy > maxCy) maxCy = gy;
        }
      }
    }

    if (maxCx < 0) return { x: 0, y: 0, w: 0, h: 0 };

    const x0 = Math.max(0, minCx * CHUNK_SIZE - ChunkManager.LIGHT_BLEED_RADIUS);
    const y0 = Math.max(0, minCy * CHUNK_SIZE - ChunkManager.LIGHT_BLEED_RADIUS);
    const x1 = Math.min(this.width, (maxCx + 1) * CHUNK_SIZE + ChunkManager.LIGHT_BLEED_RADIUS);
    const y1 = Math.min(this.height, (maxCy + 1) * CHUNK_SIZE + ChunkManager.LIGHT_BLEED_RADIUS);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
}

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
import { decodeChunkRLE, encodeChunkRLE } from './rle.ts';
import { Y_CAVES_START, Y_EXOSPHERE, Y_SEA_LEVEL } from '../types.ts';
import { generateChunk } from '../world/worldGen.ts';

export interface Chunk {
  cx: number;
  cy: number;
  key: string;
  cells: Uint32Array;
  dirty: boolean;
  modified: boolean;
}

export type ChunkGeneratorFn = (seed: number, cx: number, cy: number) => Uint32Array;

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
  } else if (id === Mat.WATER) {
    MAT_SKY_ATTEN[id] = 3;
    MAT_BLEED_DECAY[id] = 24;
  } else if (id === Mat.GLASS || id === Mat.ICE || id === Mat.QUARTZ || id === Mat.COMET_ICE) {
    MAT_SKY_ATTEN[id] = 4;
    MAT_BLEED_DECAY[id] = 24;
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

  // Reusable lighting scratch buffers (zero per-frame allocations)
  private colLight = new Uint16Array(5 * CHUNK_SIZE);
  private lightBuf = new Uint8Array(5 * CHUNK_SIZE * 5 * CHUNK_SIZE);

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

  private generateOrBorder(cx: number, cy: number): Uint32Array {
    const n = this.borderChunks;
    if (n > 0 && (cx < -n || cx >= n)) {
      if (!this.bedrockChunk) {
        this.bedrockChunk = new Uint32Array(CHUNK_CELLS).fill(packCell(Mat.BEDROCK, 20, 0));
      }
      return this.bedrockChunk.slice();
    }
    return this.generator(this.seed, cx, cy);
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
        const encoded = encodeChunkRLE(chunk.cells);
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
        cells = decodeChunkRLE(cached);
        this.sessionCache.delete(key);
        restored = true;
      } else {
        cells = this.generateOrBorder(cx, cy);
        loaded = true;
      }

      chunk = {
        cx,
        cy,
        key,
        cells: cells.length === CHUNK_CELLS ? cells : new Uint32Array(CHUNK_CELLS),
        dirty: true,
        modified: restored,
      };
      this.chunks.set(key, chunk);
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
        const decoded = decodeChunkRLE(cached);
        color = chunkRepresentativeColor(decoded, cy);
        this.sessionColors.set(key, color);
      }
      return { loaded: false, color };
    }

    const raw = this.generateOrBorder(cx, cy);
    const cells = raw.length === CHUNK_CELLS ? raw : new Uint32Array(CHUNK_CELLS);
    const color = chunkRepresentativeColor(cells, cy);
    this.sessionCache.set(key, encodeChunkRLE(cells));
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
    if (chunk.cells[idx] !== uval) {
      chunk.cells[idx] = uval;
      chunk.dirty = true;
      chunk.modified = true;
    }
    return true;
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
    const simR = this.radius;
    const off = (this.radius - simR) * CHUNK_SIZE;
    const span = (simR * 2 + 1) * CHUNK_SIZE;
    return { x0: off, y0: off, x1: off + span, y1: off + span };
  }

  getActiveChunks(): Chunk[] {
    return Array.from(this.chunks.values());
  }

  /**
   * Packs the active chunk window into an RGBA8 snapshot buffer:
   *   R = mat (0..255)
   *   G = encodeTempByte(tempC)
   *   B = (variant << 6) | (state << 3) | flow
   *   A = lightByte (vertical sky penetration + emissive/thermal boost + local light bleed)
   */
  packSnapshot(out: Uint8Array, timeOfDay: number): void {
    const width = this.width;
    const height = this.height;
    const side = this.side;
    const grid = this.grid;
    const colLight = this.colLight;
    const lightBuf = this.lightBuf;

    // Sky daylight factor: 0.5 = noon (1.0), 0.0/1.0 = midnight (moonlight floor ~0.24)
    const wrapped = ((timeOfDay % 1) + 1) % 1;
    const dayFactor = 0.5 - 0.5 * Math.cos(wrapped * Math.PI * 2);
    let skyStart = (0.24 + 0.76 * dayFactor) * 255;

    // Attenuate top-of-viewport sky light when camera is deep underground
    if (this.originY > Y_SEA_LEVEL) {
      const depthNorm = Math.min(1, (this.originY - Y_SEA_LEVEL) / (Y_CAVES_START - Y_SEA_LEVEL));
      skyStart *= Math.max(0.05, 1 - depthNorm * 0.95);
    }

    const startLightInt = Math.round(skyStart);
    colLight.fill(startLightInt);

    // Pass 1: pack R, G, B and vertical sky penetration + emissive into lightBuf
    let pIdx = 0;
    let oIdx = 0;
    for (let gy = 0; gy < side; gy++) {
      const rowChunkBase = gy * side;
      for (let cyLocal = 0; cyLocal < CHUNK_SIZE; cyLocal++) {
        const cellRowOffset = cyLocal << CHUNK_SHIFT;
        let lx = 0;
        for (let gx = 0; gx < side; gx++) {
          const chunk = grid[rowChunkBase + gx];
          if (!chunk) {
            for (let cxLocal = 0; cxLocal < CHUNK_SIZE; cxLocal++) {
              out[oIdx] = Mat.AIR;
              out[oIdx + 1] = 0;
              out[oIdx + 2] = 0;
              lightBuf[pIdx] = colLight[lx];
              pIdx++;
              oIdx += 4;
              lx++;
            }
            continue;
          }
          const cells = chunk.cells;
          for (let cxLocal = 0; cxLocal < CHUNK_SIZE; cxLocal++) {
            const cell = cells[cellRowOffset | cxLocal];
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

            // Material emissive + thermal blackbody glow (>450°C)
            let emissive = MAT_EMISSIVE_255[mat];
            if (tempRaw > HOT_GLOW_RAW_START && mat !== Mat.AIR) {
              const hot = ((tempRaw - HOT_GLOW_RAW_START) * 220) / (HOT_GLOW_RAW_MAX - HOT_GLOW_RAW_START);
              if (hot > emissive) emissive = hot > 255 ? 255 : hot | 0;
            }

            lightBuf[pIdx] = cLight > emissive ? cLight : emissive;
            pIdx++;
            oIdx += 4;
            lx++;
          }
        }
      }
    }

    // Pass 2: fast horizontal + upward local light bleed so emissive cells & cave mouths glow cleanly
    for (let y = 0; y < height; y++) {
      const rowBase = y * width;
      // Left -> Right
      let carry = lightBuf[rowBase];
      for (let x = 1; x < width; x++) {
        const idx = rowBase + x;
        const decay = MAT_BLEED_DECAY[out[idx << 2]];
        carry = carry > decay ? carry - decay : 0;
        const cur = lightBuf[idx];
        if (carry > cur) {
          lightBuf[idx] = carry;
        } else {
          carry = cur;
        }
      }
      // Right -> Left
      carry = lightBuf[rowBase + width - 1];
      for (let x = width - 2; x >= 0; x--) {
        const idx = rowBase + x;
        const decay = MAT_BLEED_DECAY[out[idx << 2]];
        carry = carry > decay ? carry - decay : 0;
        const cur = lightBuf[idx];
        if (carry > cur) {
          lightBuf[idx] = carry;
        } else {
          carry = cur;
        }
      }
    }

    // Bottom -> Top pass + write final A channel directly to out
    const lastRow = (height - 1) * width;
    for (let x = 0; x < width; x++) {
      out[((lastRow + x) << 2) + 3] = lightBuf[lastRow + x];
    }
    for (let y = height - 2; y >= 0; y--) {
      const rowBase = y * width;
      const belowBase = rowBase + width;
      for (let x = 0; x < width; x++) {
        const idx = rowBase + x;
        const below = lightBuf[belowBase + x];
        const decay = MAT_BLEED_DECAY[out[idx << 2]];
        const bled = below > decay ? below - decay : 0;
        const cur = lightBuf[idx];
        const finalLight = bled > cur ? bled : cur;
        lightBuf[idx] = finalLight;
        out[(idx << 2) + 3] = finalLight;
      }
    }
  }
}

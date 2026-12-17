import { AMBIENT_TEMP_C, CHUNK_SHIFT, decodeTempByte } from './cell.ts';
import { MAT_STATE, Mat, StateKind, isLiquidMat, isSolidMat } from './materials.ts';
import type {
  CellInspectInfo,
  SimEvent,
  WeatherType,
  WorkerCommand,
  WorkerFrameMessage,
  WorkerLoadProgressMessage,
  WorkerToMainMessage,
  WorldGridView,
} from '../types.ts';

export type FrameListener = (bridge: SimWorkerBridge) => void;
export type LoadProgressListener = (msg: WorkerLoadProgressMessage) => void;

function isTerrainSurfaceMat(mat: number): boolean {
  switch (mat) {
    case Mat.GRASS:
    case Mat.TOPSOIL:
    case Mat.SAND:
    case Mat.SANDSTONE:
    case Mat.SNOW:
    case Mat.ICE:
    case Mat.GRANITE:
    case Mat.BASALT:
    case Mat.MUD:
    case Mat.WET_SAND:
    case Mat.GRAVEL:
    case Mat.OBSIDIAN:
    case Mat.BEDROCK:
    case Mat.GLASS:
    case Mat.IRON:
    case Mat.GOLD:
    case Mat.COPPER:
    case Mat.QUARTZ:
    case Mat.ASTEROID:
    case Mat.COMET_ICE:
    case Mat.TENT_CLOTH:
      return true;
    default:
      return false;
  }
}

/**
 * Main-thread bridge to the dedicated Cellular Simulation Web Worker.
 * Manages Transferable ArrayBuffer ping-pong and exposes a synchronous
 * WorldGridView over the latest RGBA8 snapshot.
 */
export class SimWorkerBridge implements WorldGridView {
  private readonly worker: Worker;
  private snapshot: Uint8Array | null = null;
  private stepInFlight = false;
  private preloading = false;
  private fatalError: string | null = null;
  private readonly eventQueue: SimEvent[] = [];
  private onFrameListener: FrameListener | null = null;
  private onLoadProgressListener: LoadProgressListener | null = null;

  _originX = 0;
  _originY = 0;
  _width = 0;
  _height = 0;
  /** Window-local rectangle refreshed by the latest frame, for sub-rect GPU uploads. */
  dirtyX = 0;
  dirtyY = 0;
  dirtyW = 0;
  dirtyH = 0;

  tick = 0;
  activeChunks = 0;
  tkCount = 0;
  tkX = 0;
  tkY = 0;
  tkCompressed = 0;
  frameVersion = 0;

  constructor(onFrame?: FrameListener, onLoadProgress?: LoadProgressListener) {
    this.onFrameListener = onFrame ?? null;
    this.onLoadProgressListener = onLoadProgress ?? null;
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (ev: MessageEvent<WorkerToMainMessage>) => {
      const msg = ev.data;
      if (msg.type === 'frame') {
        this.handleFrame(msg);
      } else if (msg.type === 'load_progress') {
        if (msg.done) {
          this.preloading = false;
        }
        if (this.onLoadProgressListener) {
          this.onLoadProgressListener(msg);
        }
      }
    };
    // Without these, an uncaught worker exception leaves stepInFlight latched and
    // freezes physics forever. Clear the latch so the main loop keeps running.
    this.worker.onerror = (ev: ErrorEvent) => {
      this.fatalError = ev.message || 'sim worker error';
      this.stepInFlight = false;
      this.preloading = false;
    };
    this.worker.onmessageerror = () => {
      this.fatalError = 'sim worker message deserialization failed';
      this.stepInFlight = false;
    };
  }

  get originX(): number {
    return this._originX;
  }

  get originY(): number {
    return this._originY;
  }

  get width(): number {
    return this._width;
  }

  get height(): number {
    return this._height;
  }

  getSnapshot(): Uint8Array | null {
    return this.snapshot;
  }

  hasSnapshot(): boolean {
    return this.snapshot !== null;
  }

  isStepInFlight(): boolean {
    return this.stepInFlight;
  }

  /** Non-null when the worker reported an unrecoverable error and physics is stalled. */
  getFatalError(): string | null {
    return this.fatalError;
  }

  setFrameListener(listener: FrameListener | null): void {
    this.onFrameListener = listener;
  }

  setLoadProgressListener(listener: LoadProgressListener | null): void {
    this.onLoadProgressListener = listener;
  }

  send(cmd: WorkerCommand): void {
    this.worker.postMessage(cmd);
  }

  init(
    seed: number,
    chunkRadius: 1 | 2 | 3 | 4 | 5,
    structuralCollapse: boolean,
    centerX: number,
    centerY: number
  ): void {
    this.stepInFlight = false;
    this.preloading = true;
    this.send({
      type: 'init',
      seed,
      chunkRadius,
      structuralCollapse,
      centerX,
      centerY,
    });
  }

  preload(centerX: number, centerY: number): void {
    this.stepInFlight = false;
    this.preloading = true;
    this.send({ type: 'preload', centerX, centerY });
  }

  step(centerX: number, centerY: number, timeOfDay: number, weather: WeatherType): boolean {
    if (this.stepInFlight || this.preloading) return false;
    this.stepInFlight = true;
    this.send({ type: 'step', centerX, centerY, timeOfDay, weather });
    return true;
  }

  setBorder(halfWidthCells: number): void {
    this.send({
      type: 'set_border',
      halfWidthChunks: halfWidthCells > 0 ? Math.max(1, Math.round(halfWidthCells / 128)) : 0,
    });
  }

  setSettings(chunkRadius: 1 | 2 | 3 | 4 | 5, structuralCollapse: boolean): void {
    this.send({ type: 'set_settings', chunkRadius, structuralCollapse });
  }

  setWorldGen(config: import('../types.ts').WorldGenConfig): void {
    this.send({ type: 'set_world_gen', config });
  }

  resetWorld(seed: number, centerX: number, centerY: number): void {
    this.stepInFlight = false;
    this.preloading = true;
    this.send({ type: 'reset_world', seed, centerX, centerY });
  }

  consumeEvents(): SimEvent[] {
    if (this.eventQueue.length === 0) return [];
    return this.eventQueue.splice(0, this.eventQueue.length);
  }

  // ---------------------------------------------------------------------------
  // Synchronous WorldGridView over the latest Transferable RGBA8 snapshot
  // ---------------------------------------------------------------------------

  getMat(wx: number, wy: number): number {
    const snap = this.snapshot;
    if (!snap) return Mat.AIR;
    const lx = Math.floor(wx) - this._originX;
    const ly = Math.floor(wy) - this._originY;
    if (lx < 0 || ly < 0 || lx >= this._width || ly >= this._height) return Mat.AIR;
    return snap[(ly * this._width + lx) << 2];
  }

  getTempC(wx: number, wy: number): number {
    const snap = this.snapshot;
    if (!snap) return AMBIENT_TEMP_C;
    const lx = Math.floor(wx) - this._originX;
    const ly = Math.floor(wy) - this._originY;
    if (lx < 0 || ly < 0 || lx >= this._width || ly >= this._height) return AMBIENT_TEMP_C;
    return decodeTempByte(snap[((ly * this._width + lx) << 2) + 1]);
  }

  isSolid(wx: number, wy: number): boolean {
    const mat = this.getMat(wx, wy);
    // Foliage, clouds, smoke, gases, falling particles, snow, ash, and space dust never block hero flight/movement
    switch (mat) {
      case Mat.AIR:
      case Mat.HARDWOOD:
      case Mat.SOFTWOOD:
      case Mat.LEAVES:
      case Mat.CHERRY_LEAVES:
      case Mat.AUTUMN_LEAVES:
      case Mat.TORCH:
      case Mat.WALL_STONE:
      case Mat.WALL_WOOD:
      case Mat.VINE:
      case Mat.WILDFLOWER:
      case Mat.KELP:
      case Mat.CLOUD:
      case Mat.SMOKE:
      case Mat.STEAM:
      case Mat.NATURAL_GAS:
      case Mat.FIRE:
      case Mat.SPARK:
      case Mat.SEED:
      case Mat.SNOW:
      case Mat.ASH:
      case Mat.SPACE_DUST:
        return false;
      default: {
        if (!isSolidMat(mat)) return false;
        // Isolated hail/ice specks suspended in the sky never block flight
        if (mat === Mat.ICE && this.getMat(wx, wy + 1) === Mat.AIR) {
          return false;
        }
        // Falling, sliding, or air-suspended powders never freeze/block the flying hero
        if (MAT_STATE[mat] === StateKind.POWDER) {
          if (this.getMat(wx, wy + 1) === Mat.AIR) return false;
          const snap = this.snapshot;
          if (snap) {
            const lx = Math.floor(wx) - this._originX;
            const ly = Math.floor(wy) - this._originY;
            if (lx >= 0 && ly >= 0 && lx < this._width && ly < this._height) {
              const flow = snap[((ly * this._width + lx) << 2) + 2] & 3;
              if (flow !== 0) return false;
            }
          }
        }
        return true;
      }
    }
  }

  isLiquid(wx: number, wy: number): boolean {
    return isLiquidMat(this.getMat(wx, wy));
  }

  inspect(wx: number, wy: number): CellInspectInfo | null {
    const snap = this.snapshot;
    if (!snap) return null;
    const ix = Math.floor(wx);
    const iy = Math.floor(wy);
    const lx = ix - this._originX;
    const ly = iy - this._originY;
    if (lx < 0 || ly < 0 || lx >= this._width || ly >= this._height) return null;
    const offset = (ly * this._width + lx) << 2;
    const mat = snap[offset] as Mat;
    const tempC = decodeTempByte(snap[offset + 1]);
    return {
      wx: ix,
      wy: iy,
      cx: ix >> CHUNK_SHIFT,
      cy: iy >> CHUNK_SHIFT,
      mat,
      tempC,
      solid: isSolidMat(mat),
    };
  }

  /**
   * Finds the exact integer world Y of the topmost terrain surface cell at `wx`
   * near `hintY` within the currently loaded snapshot. Scans up if `hintY` is
   * inside solid terrain, or down if in air/foliage/water, skipping flora canopies.
   */
  findSurfaceY(wx: number, hintY: number): number | null {
    const snap = this.snapshot;
    if (!snap || this._width <= 0 || this._height <= 0) return null;

    const lx = Math.floor(wx) - this._originX;
    const ly = Math.floor(hintY) - this._originY;
    if (lx < 0 || lx >= this._width || ly < 0 || ly >= this._height) {
      return null;
    }

    const width = this._width;
    const height = this._height;
    const matAt = (y: number): number => snap[(y * width + lx) << 2];

    if (isTerrainSurfaceMat(matAt(ly))) {
      let y = ly;
      let fallback = -1;
      while (y > 0) {
        if (!isTerrainSurfaceMat(matAt(y - 1))) {
          let clear = 0;
          for (let k = y - 1; k >= 0 && clear < 8; k--) {
            if (isTerrainSurfaceMat(matAt(k))) break;
            clear++;
          }
          if (clear >= 8 || y - 1 - clear < 0) {
            return this._originY + y;
          }
          if (fallback === -1) fallback = y;
          y = y - 1 - clear;
          continue;
        }
        y--;
      }
      return this._originY + (fallback !== -1 ? fallback : 0);
    }

    for (let y = ly; y < height; y++) {
      if (isTerrainSurfaceMat(matAt(y))) {
        return this._originY + y;
      }
    }
    return null;
  }

  dispose(): void {
    this.worker.terminate();
    this.snapshot = null;
    this.preloading = false;
    this.stepInFlight = false;
    this.onFrameListener = null;
    this.onLoadProgressListener = null;
    this.eventQueue.length = 0;
  }

  private handleFrame(msg: WorkerFrameMessage): void {
    // The bridge owns a persistent snapshot; the worker sends only the changed rectangle.
    const sizeChanged =
      !this.snapshot || this._width !== msg.width || this._height !== msg.height;

    if (sizeChanged) {
      this.snapshot = new Uint8Array(msg.width * msg.height * 4);
    }
    this._originX = msg.originX;
    this._originY = msg.originY;
    this._width = msg.width;
    this._height = msg.height;
    this.dirtyX = msg.dirtyX;
    this.dirtyY = msg.dirtyY;
    this.dirtyW = msg.dirtyW;
    this.dirtyH = msg.dirtyH;

    if (msg.buffer && msg.dirtyW > 0 && msg.dirtyH > 0 && this.snapshot) {
      const src = new Uint8Array(msg.buffer);
      const dst = this.snapshot;
      const width = msg.width;
      const rowBytes = msg.dirtyW << 2;
      for (let row = 0; row < msg.dirtyH; row++) {
        const dstStart = ((msg.dirtyY + row) * width + msg.dirtyX) << 2;
        dst.set(src.subarray(row * rowBytes, row * rowBytes + rowBytes), dstStart);
      }
      // Hand the transferable back for reuse rather than letting it churn the GC.
      const buf = msg.buffer;
      if (buf instanceof ArrayBuffer && buf.byteLength > 0) {
        this.worker.postMessage({ type: 'return_buffer', buffer: buf } as WorkerCommand, [buf]);
      }
    }

    // A window move or resize invalidates the whole mirrored snapshot.
    if (sizeChanged) {
      this.dirtyX = 0;
      this.dirtyY = 0;
      this.dirtyW = msg.width;
      this.dirtyH = msg.height;
    }

    this.tick = msg.tick;
    this.activeChunks = msg.activeChunks;
    this.tkCount = msg.tkCount;
    this.tkX = msg.tkX;
    this.tkY = msg.tkY;
    this.tkCompressed = msg.tkCompressed;
    this.frameVersion++;
    this.stepInFlight = false;

    if (msg.events.length > 0) {
      for (let i = 0; i < msg.events.length; i++) {
        this.eventQueue.push(msg.events[i]);
      }
      if (this.eventQueue.length > 128) {
        this.eventQueue.splice(0, this.eventQueue.length - 128);
      }
    }

    if (this.onFrameListener) {
      this.onFrameListener(this);
    }
  }
}

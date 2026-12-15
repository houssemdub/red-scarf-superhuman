import {
  AMBIENT_TEMP_C,
  CHUNK_SHIFT,
  MAX_TEMP_C,
  MIN_TEMP_C,
  encodeTempByte,
  getFlow,
  getState,
  getTempC,
  getVariant,
  hashVariant,
  packCell,
  setFlow,
  setParity,
  setState,
  setTempC,
  withMat,
} from './cell.ts';
import {
  KEEP_MAT,
  MAT_BREAK_INTO,
  MAT_CONDUCTIVITY,
  MAT_DEFAULT_TEMP,
  MAT_DENSITY,
  MAT_ELECTRIC,
  MAT_FLAMMABLE,
  MAT_HARDNESS,
  MAT_HEAT_CAPACITY,
  MAT_MAX_SPAN,
  MAT_STATE,
  MAT_STATE_HIGH,
  MAT_STATE_LOW,
  MAT_TEMP_HIGH,
  MAT_TEMP_LOW,
  MAT_VISCOSITY,
  Mat,
  StateKind,
  isGasOrEmpty,
  lookupReaction,
} from './materials.ts';
import type { ChunkManager } from './chunkManager.ts';
import {
  Y_EXOSPHERE,
  Y_SEA_LEVEL,
  Y_TROPOSPHERE,
  getGravityAtY,
  type EvolutionStage,
  type SimEvent,
  type WeatherType,
} from '../types.ts';

interface GravityZone {
  x: number;
  y: number;
  radius: number;
  r2: number;
  remainingTicks: number;
}

interface TkProjectile {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  isMeteor: boolean;
  power: number;
  stage: EvolutionStage;
  count: number;
  radius: number;
  mats: Uint8Array;
  temps: Float32Array;
  ox: Float32Array;
  oy: Float32Array;
  age: number;
}

interface SolarProjectile {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  power: number;
  stage: EvolutionStage;
  age: number;
  maxAge: number;
}

const MAX_EVENTS = 64;
const MAX_GRAVITY_ZONES = 16;
const MAX_TK_CELLS = 768;
const MAX_PROJECTILES = 12;
const MAX_SOLAR_FLARES = 8;
const MAX_FLOOD_QUEUE = 16384;

// Cardinal neighbor offsets
const DX4 = [0, 0, -1, 1];
const DY4 = [-1, 1, 0, 0];

export class PhysicsEngine {
  readonly chunks: ChunkManager;
  structuralCollapse: boolean;
  tick = 0;

  // Exposed Telekinesis telemetry for WorkerFrameMessage
  tkCount = 0;
  tkX = 0;
  tkY = 0;
  tkCompressed = 0;

  private tkStage: EvolutionStage = 0;
  private readonly tkMat = new Uint8Array(MAX_TK_CELLS);
  private readonly tkTemp = new Float32Array(MAX_TK_CELLS);
  private readonly tkOx = new Float32Array(MAX_TK_CELLS);
  private readonly tkOy = new Float32Array(MAX_TK_CELLS);

  private readonly projectiles: TkProjectile[] = [];
  private readonly solarFlares: SolarProjectile[] = [];
  private readonly gravityZones: GravityZone[] = [];
  private readonly events: SimEvent[] = [];

  // Allocation-free per-tick step stamp & flood BFS scratch buffers
  private movedStamp = new Uint16Array(640 * 640);
  private stampWidth = 640;
  private stampHeight = 640;
  private currentStamp = 1;

  private readonly floodQueueX = new Int32Array(MAX_FLOOD_QUEUE);
  private readonly floodQueueY = new Int32Array(MAX_FLOOD_QUEUE);
  private floodVisited = new Uint16Array(640 * 640);
  private floodStamp = 1;

  // Fast xorshift32 PRNG state
  private rng = 0x9e3779b9;

  constructor(chunks: ChunkManager, structuralCollapse = true) {
    this.chunks = chunks;
    this.structuralCollapse = structuralCollapse;
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      this.projectiles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        isMeteor: false,
        power: 1,
        stage: 0,
        count: 0,
        radius: 4,
        mats: new Uint8Array(MAX_TK_CELLS),
        temps: new Float32Array(MAX_TK_CELLS),
        ox: new Float32Array(MAX_TK_CELLS),
        oy: new Float32Array(MAX_TK_CELLS),
        age: 0,
      });
    }
    for (let i = 0; i < MAX_SOLAR_FLARES; i++) {
      this.solarFlares.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 6,
        power: 1,
        stage: 0,
        age: 0,
        maxAge: 90,
      });
    }
  }

  resetState(): void {
    this.tick = 0;
    this.tkCount = 0;
    this.tkCompressed = 0;
    this.gravityZones.length = 0;
    this.events.length = 0;
    for (let i = 0; i < this.projectiles.length; i++) {
      this.projectiles[i].active = false;
    }
    for (let i = 0; i < this.solarFlares.length; i++) {
      this.solarFlares[i].active = false;
    }
    this.movedStamp.fill(0);
    this.currentStamp = 1;
  }

  private randU32(): number {
    let x = this.rng | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rng = x;
    return x >>> 0;
  }

  private randFloat(): number {
    return (this.randU32() & 0xffff) / 65536;
  }

  private pushEvent(kind: SimEvent['kind'], x: number, y: number, intensity: number): void {
    if (this.events.length >= MAX_EVENTS) return;
    this.events.push({ kind, x, y, intensity });
  }

  private ensureScratchSize(width: number, height: number): void {
    if (width !== this.stampWidth || height !== this.stampHeight) {
      const size = width * height;
      this.movedStamp = new Uint16Array(size);
      this.floodVisited = new Uint16Array(size);
      this.stampWidth = width;
      this.stampHeight = height;
      this.currentStamp = 1;
      this.floodStamp = 1;
    }
  }

  private getEffectiveGravity(wx: number, wy: number): number {
    const zones = this.gravityZones;
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      const dx = wx - z.x;
      const dy = wy - z.y;
      if (dx * dx + dy * dy <= z.r2) {
        return -1.0;
      }
    }
    return getGravityAtY(wy);
  }

  private markMoved(lx: number, ly: number, width: number): void {
    if (lx >= 0 && ly >= 0 && lx < width && ly < this.stampHeight) {
      this.movedStamp[ly * width + lx] = this.currentStamp;
    }
  }

  private swapCells(
    ax: number,
    ay: number,
    aVal: number,
    bx: number,
    by: number,
    bVal: number,
    originX: number,
    originY: number,
    width: number,
    parity: number
  ): void {
    this.chunks.setCell(bx, by, setParity(aVal, parity));
    this.chunks.setCell(ax, ay, setParity(bVal, parity));
    this.markMoved(bx - originX, by - originY, width);
    this.markMoved(ax - originX, ay - originY, width);
  }

  /**
   * Advances the cellular physics engine by one tick.
   * Returns a slice of SimEvents emitted during this tick.
   */
  step(weather: WeatherType = 'clear'): SimEvent[] {
    this.tick++;
    const parity = this.tick & 1;
    this.events.length = 0;

    // Update temporary gravity-flip zones
    for (let i = this.gravityZones.length - 1; i >= 0; i--) {
      const z = this.gravityZones[i];
      z.remainingTicks--;
      if (z.remainingTicks <= 0) {
        this.gravityZones.splice(i, 1);
      }
    }

    const { originX, originY, width, height } = this.chunks.getOrigin();
    this.ensureScratchSize(width, height);

    this.currentStamp++;
    if (this.currentStamp >= 65535) {
      this.movedStamp.fill(0);
      this.currentStamp = 1;
    }

    // Advance hurled telekinesis, meteor & solar flare projectiles
    this.stepProjectiles();
    this.stepSolarFlares();

    // Real cellular weather precipitation (rain, snow, storm lightning) only inside simulated core
    const sb = this.chunks.getSimBounds();
    this.stepWeather(weather, originX + sb.x0, originY + sb.y0, sb.x1 - sb.x0, sb.y1 - sb.y0, parity);

    const doCollapse = this.structuralCollapse && (this.tick & 3) === 0;
    const stamp = this.currentStamp;
    const movedStamp = this.movedStamp;

    // Chunk sleeping: quiescent chunks (and their neighbours) are skipped entirely.
    // `simTick` must be current before the mask is built so activity stamps line up.
    // The wake window is wider than the 4-tick collapse cadence, so a chunk that just
    // changed is always re-evaluated by a collapse pass without scanning the whole grid.
    this.chunks.simTick = this.tick;
    const wakeMask = this.chunks.computeWakeMask();
    const side = this.chunks.getSide();

    // Bottom-to-top scan so falling matter settles cleanly without single-tick gaps.
    // Alternating horizontal direction eliminates lateral directional bias.
    for (let ly = sb.y1 - 1; ly >= sb.y0; ly--) {
      const wy = originY + ly;
      const rowBase = ly * width;
      const chunkRow = (ly >>> CHUNK_SHIFT) * side;
      const leftToRight = ((this.tick + ly) & 1) === 0;
      const startX = leftToRight ? sb.x0 : sb.x1 - 1;
      const endX = leftToRight ? sb.x1 : sb.x0 - 1;
      const stepX = leftToRight ? 1 : -1;

      for (let lx = startX; lx !== endX; lx += stepX) {
        if (wakeMask[chunkRow + (lx >>> CHUNK_SHIFT)] === 0) continue;
        const idx = rowBase + lx;
        if (movedStamp[idx] === stamp) continue;

        const wx = originX + lx;
        let cell = this.chunks.getCell(wx, wy);
        let mat = cell & 0xff;
        if (mat === Mat.AIR) continue;

        // 1. Thermal conduction & phase transitions (Sandboxels doHeat)
        cell = this.stepHeat(wx, wy, cell, mat);
        mat = cell & 0xff;
        if (mat === Mat.AIR) continue;

        // 2. Electricity propagation & Joule heating (Sandboxels doElectricity)
        if (MAT_ELECTRIC[mat] > 0) {
          cell = this.stepElectricity(wx, wy, cell, mat);
          mat = cell & 0xff;
          if (mat === Mat.AIR) continue;
        }

        // 3. Pairwise Sandboxels chemical/material reactions
        const reactedCell = this.stepReactions(wx, wy, cell, mat, originX, originY, width, parity);
        if (reactedCell === -1) continue; // cell moved/exploded/consumed
        cell = reactedCell;
        mat = cell & 0xff;
        if (mat === Mat.AIR) continue;

        // 4. Material-specific kinematics & special behaviors
        const kind = MAT_STATE[mat];
        const grav = this.getEffectiveGravity(wx, wy);

        if (kind === StateKind.SOLID) {
          if (mat === Mat.EMBER) {
            this.stepEmber(wx, wy, cell, originX, originY, width, parity);
            continue;
          }
          if (doCollapse && grav > 0.1) {
            const maxSpan = MAT_MAX_SPAN[mat];
            if (maxSpan > 0) {
              this.checkOverhangCollapse(wx, wy, cell, mat, maxSpan);
            }
          }
          continue;
        }

        if (kind === StateKind.POWDER) {
          this.stepPowder(wx, wy, cell, mat, grav, originX, originY, width, parity);
          continue;
        }

        if (kind === StateKind.LIQUID) {
          this.stepLiquid(wx, wy, cell, mat, grav, originX, originY, width, parity);
          continue;
        }

        if (kind === StateKind.GAS) {
          this.stepGas(wx, wy, cell, mat, grav, weather, originX, originY, width, parity);
          continue;
        }

        if (kind === StateKind.ENERGY) {
          this.stepEnergy(wx, wy, cell, mat, grav, originX, originY, width, parity);
        }
      }
    }

    // Returned by reference: the worker structured-clones it during postMessage
    // before the next tick clears it. Callers must not retain or mutate the array.
    return this.events;
  }

  private stepHeat(wx: number, wy: number, cell: number, mat: number): number {
    let temp = getTempC(cell);

    // Immediate phase transition check if cell already crossed threshold (e.g., from thermal brush/beam)
    const immediate = this.tryPhaseTransition(wx, wy, mat, temp);
    if (immediate !== -1) return immediate;

    const condA = MAT_CONDUCTIVITY[mat];
    const capA = MAT_HEAT_CAPACITY[mat];
    let changed = false;

    // Symmetric cardinal conduction with 4 neighbors.
    // Heat capacity splits the exchange so total heat is conserved: a high-capacity cell
    // barely moves while its low-capacity neighbour does, which is what makes rock and
    // dense metal read as heat sinks. Equal capacities reduce to the plain `rate * diff`.
    for (let i = 0; i < 4; i++) {
      const nx = wx + DX4[i];
      const ny = wy + DY4[i];
      if (!this.chunks.isInBounds(nx, ny)) continue;
      const nCell = this.chunks.getCell(nx, ny);
      const nMat = nCell & 0xff;
      const nTemp = nMat === Mat.AIR && nCell === 0 ? AMBIENT_TEMP_C : getTempC(nCell);
      const diff = nTemp - temp;
      if (diff > 0.5 || diff < -0.5) {
        let rate = (condA + MAT_CONDUCTIVITY[nMat]) * 0.06;
        if (nMat === Mat.AIR && (mat === Mat.ICE || mat === Mat.SNOW)) {
          rate *= 0.12;
        }
        const capN = MAT_HEAT_CAPACITY[nMat];
        const invSum = 1 / (capA + capN);
        const deltaA = diff * rate * 2 * capN * invSum;
        const deltaB = diff * rate * 2 * capA * invSum;
        temp += deltaA;
        changed = true;
        if (nMat !== Mat.AIR) {
          this.chunks.setCell(nx, ny, setTempC(nCell, nTemp - deltaB));
        }
      }
    }

    // High-altitude atmospheric cooling for rising steam -> cloud formation
    if (mat === Mat.STEAM && wy < Y_TROPOSPHERE && temp > 40) {
      temp -= 3.5;
      changed = true;
    }

    // Clamp temperature
    if (temp < MIN_TEMP_C) temp = MIN_TEMP_C;
    else if (temp > MAX_TEMP_C) temp = MAX_TEMP_C;

    const postTransition = this.tryPhaseTransition(wx, wy, mat, temp);
    if (postTransition !== -1) return postTransition;

    // Spontaneous heat ignition for flammable materials approaching combustion temperature
    const flam = MAT_FLAMMABLE[mat];
    if (flam > 0 && temp >= MAT_TEMP_HIGH[mat] * 0.88 && this.randFloat() < flam * 0.25) {
      const fireCell = packCell(Mat.FIRE, Math.max(temp, MAT_DEFAULT_TEMP[Mat.FIRE]), hashVariant(wx, wy), 0, 0, this.tick & 1);
      this.chunks.setCell(wx, wy, fireCell);
      return fireCell;
    }

    if (changed) {
      const updated = setTempC(cell, temp);
      this.chunks.setCell(wx, wy, updated);
      return updated;
    }

    return cell;
  }

  private tryPhaseTransition(wx: number, wy: number, mat: number, temp: number): number {
    if (temp >= MAT_TEMP_HIGH[mat]) {
      const nextMat = MAT_STATE_HIGH[mat];
      if (nextMat !== mat) {
        if (mat === Mat.WATER && nextMat === Mat.STEAM && (this.randU32() & 15) === 0) {
          this.pushEvent('boil', wx, wy, 0.4);
        }
        const nextCell =
          nextMat === Mat.AIR
            ? 0
            : packCell(nextMat, temp, hashVariant(wx, wy), 0, 0, this.tick & 1);
        this.chunks.setCell(wx, wy, nextCell);
        return nextCell;
      }
    }

    if (temp <= MAT_TEMP_LOW[mat]) {
      const nextMat = MAT_STATE_LOW[mat];
      if (nextMat !== mat) {
        const nextCell =
          nextMat === Mat.AIR
            ? 0
            : packCell(nextMat, temp, hashVariant(wx, wy), 0, 0, this.tick & 1);
        this.chunks.setCell(wx, wy, nextCell);
        return nextCell;
      }
    }

    return -1;
  }

  private stepElectricity(wx: number, wy: number, cell: number, mat: number): number {
    const charge = getState(cell);
    const isSpark = mat === Mat.SPARK;
    if (!isSpark && charge === 0) return cell;

    // Active charge front propagates across conductive neighbors with Joule heating (+18°C)
    if (isSpark || charge >= 3) {
      const myElec = MAT_ELECTRIC[mat];
      for (let i = 0; i < 4; i++) {
        const nx = wx + DX4[i];
        const ny = wy + DY4[i];
        if (!this.chunks.isInBounds(nx, ny)) continue;
        const nCell = this.chunks.getCell(nx, ny);
        const nMat = nCell & 0xff;
        if (nMat === Mat.AIR) continue;

        if (nMat === Mat.NATURAL_GAS) {
          this.explodeAt(nx, ny, 13, true, 1);
          return cell;
        }
        if (nMat === Mat.OIL && this.randFloat() < 0.65) {
          this.chunks.setCell(nx, ny, packCell(Mat.FIRE, 750, hashVariant(nx, ny), 0, 0, this.tick & 1));
          continue;
        }

        const nElec = MAT_ELECTRIC[nMat];
        if (nElec > 0 && nMat !== Mat.SPARK && getState(nCell) === 0) {
          if (this.randFloat() < myElec * nElec + 0.15) {
            const heated = setTempC(nCell, getTempC(nCell) + 18);
            this.chunks.setCell(nx, ny, setState(heated, 4));
          }
        }
      }
    }

    if (!isSpark) {
      const nextCell = setState(cell, charge - 1);
      this.chunks.setCell(wx, wy, nextCell);
      return nextCell;
    }

    return cell;
  }

  private stepReactions(
    wx: number,
    wy: number,
    cell: number,
    mat: number,
    originX: number,
    originY: number,
    width: number,
    parity: number
  ): number {
    const startDir = this.randU32() & 3;
    for (let k = 0; k < 4; k++) {
      const d = (startDir + k) & 3;
      const nx = wx + DX4[d];
      const ny = wy + DY4[d];
      if (!this.chunks.isInBounds(nx, ny)) continue;
      const nCell = this.chunks.getCell(nx, ny);
      const nMat = nCell & 0xff;
      if (nMat === Mat.AIR || nMat === mat) continue;

      const rule = lookupReaction(mat, nMat);
      if (!rule) continue;
      if (rule.chance < 1 && this.randFloat() >= rule.chance) continue;

      if (rule.explodeRadius && rule.explodeRadius > 0) {
        this.explodeAt(wx, wy, rule.explodeRadius, true, 1);
        return -1;
      }

      const delta = rule.tempDelta ?? 0;
      let nextA = cell;
      if (rule.outA !== KEEP_MAT) {
        if (rule.outA === Mat.AIR) {
          nextA = 0;
        } else {
          const tempA = this.computeReactionTemp(rule.outA, getTempC(cell) + delta);
          nextA = packCell(rule.outA, tempA, getVariant(cell), 0, 0, parity);
        }
        this.chunks.setCell(wx, wy, nextA);
        this.markMoved(wx - originX, wy - originY, width);
      } else if (delta !== 0) {
        nextA = setTempC(cell, getTempC(cell) + delta);
        this.chunks.setCell(wx, wy, nextA);
      }

      if (rule.outB !== KEEP_MAT) {
        let nextB = 0;
        if (rule.outB !== Mat.AIR) {
          const tempB = this.computeReactionTemp(rule.outB, getTempC(nCell) + (rule.outA === KEEP_MAT ? delta : 0));
          nextB = packCell(rule.outB, tempB, getVariant(nCell), 0, 0, parity);
        }
        this.chunks.setCell(nx, ny, nextB);
        this.markMoved(nx - originX, ny - originY, width);
      }

      if (
        (rule.outA === Mat.STEAM || rule.outB === Mat.STEAM) &&
        (this.randU32() & 7) === 0
      ) {
        this.pushEvent('boil', wx, wy, 0.5);
      }

      return nextA;
    }

    return cell;
  }

  private computeReactionTemp(outMat: number, rawTemp: number): number {
    let t = rawTemp;
    if (outMat === Mat.STEAM || outMat === Mat.FIRE || outMat === Mat.SPARK) {
      const floor = MAT_DEFAULT_TEMP[outMat];
      if (t < floor) t = floor;
    } else if (outMat === Mat.OBSIDIAN || outMat === Mat.BASALT) {
      const cap = MAT_TEMP_HIGH[outMat] - 80;
      if (t > cap) t = cap;
    }
    return t;
  }

  private isSupportedDirectly(wx: number, wy: number, mat: number): boolean {
    const belowMat = this.chunks.getCell(wx, wy + 1) & 0xff;
    const belowKind = MAT_STATE[belowMat];
    if (belowKind === StateKind.SOLID || belowKind === StateKind.POWDER) return true;
    // Buoyancy support: ice floats on water, obsidian crust floats on denser magma
    if (belowKind === StateKind.LIQUID && MAT_DENSITY[belowMat] >= MAT_DENSITY[mat]) return true;
    return false;
  }

  private checkOverhangCollapse(
    wx: number,
    wy: number,
    cell: number,
    mat: number,
    maxSpan: number
  ): void {
    // Supported directly from beneath? Fast exit for 99% of terrain.
    if (this.isSupportedDirectly(wx, wy, mat)) return;

    // Scan contiguous solid beam left up to maxSpan for a grounded column beneath
    let supported = false;
    for (let d = 1; d <= maxSpan; d++) {
      const sideMat = this.chunks.getCell(wx - d, wy) & 0xff;
      if (MAT_STATE[sideMat] !== StateKind.SOLID) break;
      if (this.isSupportedDirectly(wx - d, wy, sideMat)) {
        supported = true;
        break;
      }
    }

    // Scan contiguous solid beam right up to maxSpan if not yet supported
    if (!supported) {
      for (let d = 1; d <= maxSpan; d++) {
        const sideMat = this.chunks.getCell(wx + d, wy) & 0xff;
        if (MAT_STATE[sideMat] !== StateKind.SOLID) break;
        if (this.isSupportedDirectly(wx + d, wy, sideMat)) {
          supported = true;
          break;
        }
      }
    }

    if (!supported) {
      const broken = MAT_BREAK_INTO[mat];
      const nextCell =
        broken === Mat.AIR
          ? 0
          : setFlow(withMat(cell, broken), 3);
      this.chunks.setCell(wx, wy, nextCell);
      if ((this.randU32() & 15) === 0) {
        this.pushEvent('shatter', wx, wy, 0.35);
      }
    }
  }

  private stepPowder(
    wx: number,
    wy: number,
    cell: number,
    mat: number,
    grav: number,
    originX: number,
    originY: number,
    width: number,
    parity: number
  ): void {
    // 0G space stability: float calmly unless disturbed (flow === 3)
    if (grav === 0) {
      if (getFlow(cell) === 3 && this.randFloat() < 0.25) {
        this.chunks.setCell(wx, wy, setFlow(cell, 0));
      }
      return;
    }

    // Fractional exosphere gravity
    if (grav > 0 && grav < 1 && this.randFloat() > grav) return;

    const dy = grav < 0 ? -1 : 1;
    const myDensity = MAT_DENSITY[mat];

    // Seed sprouting on moist topsoil/mud
    if (mat === Mat.SEED && dy === 1) {
      const belowMat = this.chunks.getCell(wx, wy + 1) & 0xff;
      if (belowMat === Mat.MUD || belowMat === Mat.TOPSOIL || belowMat === Mat.GRASS) {
        let moist = belowMat === Mat.MUD;
        if (!moist) {
          for (let oy = -1; oy <= 2 && !moist; oy++) {
            for (let ox = -2; ox <= 2; ox++) {
              const nm = this.chunks.getCell(wx + ox, wy + oy) & 0xff;
              if (nm === Mat.WATER || nm === Mat.MUD) {
                moist = true;
                break;
              }
            }
          }
        }
        if (moist && this.randFloat() < 0.025) {
          const stemMat = (this.randU32() & 3) === 0 ? Mat.WILDFLOWER : Mat.SOFTWOOD;
          this.chunks.setCell(wx, wy, packCell(stemMat, 20, hashVariant(wx, wy), 0, 0, parity));
          if ((this.chunks.getCell(wx, wy - 1) & 0xff) === Mat.AIR) {
            this.chunks.setCell(wx, wy - 1, packCell(Mat.LEAVES, 20, hashVariant(wx, wy - 1), 0, 0, parity));
          }
          if ((this.chunks.getCell(wx - 1, wy - 1) & 0xff) === Mat.AIR && (this.randU32() & 1) === 0) {
            this.chunks.setCell(wx - 1, wy - 1, packCell(Mat.LEAVES, 20, hashVariant(wx - 1, wy - 1), 0, 0, parity));
          }
          if ((this.chunks.getCell(wx + 1, wy - 1) & 0xff) === Mat.AIR && (this.randU32() & 1) === 0) {
            this.chunks.setCell(wx + 1, wy - 1, packCell(Mat.LEAVES, 20, hashVariant(wx + 1, wy - 1), 0, 0, parity));
          }
          return;
        }
      }
    }

    if (mat === Mat.SNOW && dy === 1 && this.chunks.isInBounds(wx, wy + 1) && (this.chunks.getCell(wx, wy + 1) & 0xff) === Mat.AIR) {
      const breeze = Math.sin(this.tick * 0.025 + wy * 0.04) >= 0 ? 1 : -1;
      // Gentle horizontal flutter through air so snowfall drifts organically
      if (this.randFloat() < 0.28) {
        const dx = this.randFloat() < 0.72 ? breeze : -breeze;
        const nx = wx + dx;
        if (this.chunks.isInBounds(nx, wy) && (this.chunks.getCell(nx, wy) & 0xff) === Mat.AIR) {
          this.swapCells(wx, wy, setFlow(cell, 3), nx, wy, 0, originX, originY, width, parity);
        }
        return;
      }
      if (this.randFloat() < 0.36) {
        const dx = this.randFloat() < 0.68 ? breeze : -breeze;
        const nx = wx + dx;
        const ny = wy + 1;
        if (this.chunks.isInBounds(nx, ny) && (this.chunks.getCell(nx, ny) & 0xff) === Mat.AIR) {
          this.swapCells(wx, wy, setFlow(cell, 3), nx, ny, 0, originX, originY, width, parity);
          return;
        }
      }
    }

    // Try straight down with falling-sand gravity acceleration (up to 3 cells/tick when falling)
    if (this.chunks.isInBounds(wx, wy + dy)) {
      const maxSteps = grav >= 0.8 && mat !== Mat.SNOW ? (getFlow(cell) === 3 ? 3 : 2) : 1;
      let landedY = wy;
      let landedCell = 0;
      for (let s = 1; s <= maxSteps; s++) {
        const ny = wy + dy * s;
        if (!this.chunks.isInBounds(wx, ny)) break;
        const c = this.chunks.getCell(wx, ny);
        const m = c & 0xff;
        if (this.canDisplaceForPowder(m, myDensity)) {
          landedY = ny;
          landedCell = c;
          // Stop in liquid instead of tunneling through multiple liquid rows at once
          if (MAT_STATE[m] === StateKind.LIQUID) break;
        } else {
          break;
        }
      }
      if (landedY !== wy) {
        this.swapCells(wx, wy, setFlow(cell, 3), wx, landedY, landedCell, originX, originY, width, parity);
        return;
      }
    }

    // Try diagonals
    const dir = (this.randU32() & 1) === 0 ? -1 : 1;
    for (let attempt = 0; attempt < 2; attempt++) {
      const dx = attempt === 0 ? dir : -dir;
      const nx = wx + dx;
      const ny = wy + dy;
      if (!this.chunks.isInBounds(nx, ny)) continue;
      const diagCell = this.chunks.getCell(nx, ny);
      const diagMat = diagCell & 0xff;
      if (this.canDisplaceForPowder(diagMat, myDensity)) {
        this.swapCells(wx, wy, setFlow(cell, 3), nx, ny, diagCell, originX, originY, width, parity);
        return;
      }
    }

    if (getFlow(cell) !== 0) {
      this.chunks.setCell(wx, wy, setFlow(cell, 0));
    }
  }

  private canDisplaceForPowder(targetMat: number, myDensity: number): boolean {
    if (targetMat === Mat.AIR) return true;
    const st = MAT_STATE[targetMat];
    if (st === StateKind.GAS || st === StateKind.ENERGY) return true;
    if (st === StateKind.LIQUID && MAT_DENSITY[targetMat] < myDensity) return true;
    return false;
  }

  private stepLiquid(
    wx: number,
    wy: number,
    cell: number,
    mat: number,
    grav: number,
    originX: number,
    originY: number,
    width: number,
    parity: number
  ): void {
    // 0G space stability: liquids float calmly unless pushed
    if (grav === 0) {
      if (getFlow(cell) === 3 && this.randFloat() < 0.2) {
        this.chunks.setCell(wx, wy, setFlow(cell, 0));
      }
      return;
    }

    if (grav > 0 && grav < 1 && this.randFloat() > grav) return;

    const visc = MAT_VISCOSITY[mat];
    const dy = grav < 0 ? -1 : 1;
    const myDensity = MAT_DENSITY[mat];
    const prevFlow = getFlow(cell);

    // 1. Fall straight with realistic fluid gravity acceleration (up to 3 cells/tick for fast liquids)
    if (this.chunks.isInBounds(wx, wy + dy)) {
      const belowCell = this.chunks.getCell(wx, wy + dy);
      const belowMat = belowCell & 0xff;
      if (this.canDisplaceForLiquid(belowMat, myDensity)) {
        if (visc <= 2 || this.randFloat() < 2 / (visc + 1)) {
          const maxSteps = grav >= 0.8 && visc <= 2 ? (prevFlow === 3 ? 3 : 2) : 1;
          let landedY = wy + dy;
          let landedCell = belowCell;
          for (let s = 2; s <= maxSteps; s++) {
            const ny = wy + dy * s;
            if (!this.chunks.isInBounds(wx, ny)) break;
            const c = this.chunks.getCell(wx, ny);
            if (this.canDisplaceForLiquid(c & 0xff, myDensity)) {
              landedY = ny;
              landedCell = c;
            } else {
              break;
            }
          }
          this.swapCells(wx, wy, setFlow(cell, 3), wx, landedY, landedCell, originX, originY, width, parity);
          return;
        }
      } else if (mat === Mat.WATER && prevFlow === 3 && belowMat === Mat.WATER && dy === 1) {
        // Occasional cool 20°C water spray droplet on waterfall impact (no hot steam spam)
        if (this.randFloat() < 0.04) {
          const sdx = (this.randU32() & 1) === 0 ? -1 : 1;
          const sx = wx + sdx;
          const sy = wy - 1;
          if (this.chunks.isInBounds(sx, sy) && (this.chunks.getCell(sx, sy) & 0xff) === Mat.AIR) {
            const sprayCell = packCell(Mat.WATER, 20, getVariant(cell), 0, sdx < 0 ? 1 : 2, parity);
            this.swapCells(wx, wy, sprayCell, sx, sy, 0, originX, originY, width, parity);
            if ((this.randU32() & 7) === 0) {
              this.pushEvent('splash', wx, wy, 0.35);
            }
            return;
          }
        }
      }
    }

    // 2. Fall diagonally
    const dir0 = prevFlow === 1 ? -1 : prevFlow === 2 ? 1 : (this.randU32() & 1) === 0 ? -1 : 1;
    for (let attempt = 0; attempt < 2; attempt++) {
      const dx = attempt === 0 ? dir0 : -dir0;
      const nx = wx + dx;
      const ny = wy + dy;
      if (!this.chunks.isInBounds(nx, ny)) continue;
      const diagCell = this.chunks.getCell(nx, ny);
      if (this.canDisplaceForLiquid(diagCell & 0xff, myDensity)) {
        if (visc <= 1 || this.randFloat() < 1 / visc) {
          const nextFlow = dx < 0 ? 1 : 2;
          this.swapCells(wx, wy, setFlow(cell, nextFlow), nx, ny, diagCell, originX, originY, width, parity);
          return;
        }
      }
    }

    // 3. Hydrostatic lateral pressure: liquid under a liquid column gushes into adjacent AIR
    const hasHeadAbove =
      this.chunks.isInBounds(wx, wy - dy) &&
      MAT_STATE[this.chunks.getCell(wx, wy - dy) & 0xff] === StateKind.LIQUID;

    if (hasHeadAbove && (visc <= 1 || this.randFloat() < 1 / visc)) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const dx = attempt === 0 ? dir0 : -dir0;
        const x1 = wx + dx;
        if (!this.chunks.isInBounds(x1, wy)) continue;
        if ((this.chunks.getCell(x1, wy) & 0xff) === Mat.AIR) {
          let targetX = x1;
          const x2 = wx + dx * 2;
          if (
            visc <= 1 &&
            this.chunks.isInBounds(x2, wy) &&
            (this.chunks.getCell(x2, wy) & 0xff) === Mat.AIR &&
            !(this.chunks.isInBounds(x1, wy + dy) && this.canDisplaceForLiquid(this.chunks.getCell(x1, wy + dy) & 0xff, myDensity))
          ) {
            targetX = x2;
          }
          const nextFlow = dx < 0 ? 1 : 2;
          this.swapCells(wx, wy, setFlow(cell, nextFlow), targetX, wy, 0, originX, originY, width, parity);
          return;
        }
      }
    }

    // 4. Brisk 1-4 cell horizontal equalization with persistent flow direction (no basin shimmer)
    if (visc > 1 && this.randFloat() >= 1 / visc) return;

    const maxSpread = visc <= 1 ? 4 : 1;
    for (let attempt = 0; attempt < 2; attempt++) {
      const dx = attempt === 0 ? dir0 : -dir0;
      let targetX = wx;
      let targetCell = 0;
      for (let dist = 1; dist <= maxSpread; dist++) {
        const tx = wx + dx * dist;
        if (!this.chunks.isInBounds(tx, wy)) break;
        const c = this.chunks.getCell(tx, wy);
        if (!this.canDisplaceForLiquid(c & 0xff, myDensity)) break;
        targetX = tx;
        targetCell = c;
        // Stop right above a drop so waterfalls pour naturally over ledges
        if (this.chunks.isInBounds(tx, wy + dy) && this.canDisplaceForLiquid(this.chunks.getCell(tx, wy + dy) & 0xff, myDensity)) {
          break;
        }
      }
      if (targetX !== wx) {
        const nextFlow = dx < 0 ? 1 : 2;
        this.swapCells(wx, wy, setFlow(cell, nextFlow), targetX, wy, targetCell, originX, originY, width, parity);
        return;
      }
    }

    // Settle calmly when bounded on both sides to eliminate flat-basin shimmer
    if (prevFlow !== 0) {
      this.chunks.setCell(wx, wy, setFlow(cell, 0));
    }
  }

  private canDisplaceForLiquid(targetMat: number, myDensity: number): boolean {
    if (targetMat === Mat.AIR) return true;
    const st = MAT_STATE[targetMat];
    if (st === StateKind.GAS || st === StateKind.ENERGY) return true;
    if (st === StateKind.LIQUID && MAT_DENSITY[targetMat] < myDensity) return true;
    return false;
  }

  private stepGas(
    wx: number,
    wy: number,
    cell: number,
    mat: number,
    grav: number,
    weather: WeatherType,
    originX: number,
    originY: number,
    width: number,
    parity: number
  ): void {
    // Smoke gently dissipates over time
    if (mat === Mat.SMOKE && this.randFloat() < 0.009) {
      this.chunks.setCell(wx, wy, 0);
      return;
    }

    // Cloud weather behavior: drift in troposphere, precipitate rain/snow, rare storm lightning
    if (mat === Mat.CLOUD) {
      if (wy > Y_EXOSPHERE && this.chunks.isInBounds(wx, wy + 1) && (this.chunks.getCell(wx, wy + 1) & 0xff) === Mat.AIR) {
        const temp = getTempC(cell);
        if (weather === 'snow' || (weather !== 'clear' && temp <= 0)) {
          if (this.randFloat() < 0.005) {
            this.chunks.setCell(wx, wy + 1, packCell(Mat.SNOW, -6, hashVariant(wx, wy + 1), 0, 3, parity));
            this.markMoved(wx - originX, wy + 1 - originY, width);
          }
        } else if (weather === 'rain' || weather === 'storm') {
          const rainChance = weather === 'storm' ? 0.009 : 0.004;
          if (this.randFloat() < rainChance) {
            this.chunks.setCell(wx, wy + 1, packCell(Mat.WATER, 16, hashVariant(wx, wy + 1), 0, 3, parity));
            this.markMoved(wx - originX, wy + 1 - originY, width);
          } else if (weather === 'storm' && this.randFloat() < 0.00025) {
            this.spawnLightning(wx, wy + 1, parity);
          }
        }
      }

      // Gentle tropospheric drift
      const windDx = weather === 'storm' ? 1 : (this.randU32() & 3) === 0 ? 1 : -1;
      const targetDy = wy > Y_TROPOSPHERE ? -1 : wy < Y_EXOSPHERE + 60 ? 1 : 0;
      const nx = wx + windDx;
      const ny = wy + targetDy;
      if (this.randFloat() < 0.25 && this.chunks.isInBounds(nx, ny) && (this.chunks.getCell(nx, ny) & 0xff) === Mat.AIR) {
        this.swapCells(wx, wy, cell, nx, ny, 0, originX, originY, width, parity);
      }
      return;
    }

    // 0G space: gases stay largely stable with minimal diffusion
    if (grav === 0) return;

    const riseDy = grav < 0 ? 1 : -1;
    const dx = ((this.randU32() % 3) | 0) - 1;

    // Prefer rising straight or diagonally (2-cell lift for lively steam/smoke)
    if (this.randFloat() < 0.82) {
      const nx = wx + dx;
      const ny = wy + riseDy;
      if (this.chunks.isInBounds(nx, ny)) {
        const target = this.chunks.getCell(nx, ny);
        const tMat = target & 0xff;
        if (tMat === Mat.AIR || (MAT_STATE[tMat] === StateKind.GAS && MAT_DENSITY[tMat] > MAT_DENSITY[mat])) {
          let finalX = nx;
          let finalY = ny;
          let finalTarget = target;
          const ny2 = ny + riseDy;
          if (tMat === Mat.AIR && this.randFloat() < 0.55 && this.chunks.isInBounds(nx, ny2)) {
            const t2 = this.chunks.getCell(nx, ny2);
            if ((t2 & 0xff) === Mat.AIR) {
              finalY = ny2;
              finalTarget = t2;
            }
          }
          this.swapCells(wx, wy, cell, finalX, finalY, finalTarget, originX, originY, width, parity);
          return;
        }
      }
    }

    // Lateral dispersion
    if (dx !== 0 && this.chunks.isInBounds(wx + dx, wy)) {
      const side = this.chunks.getCell(wx + dx, wy);
      if ((side & 0xff) === Mat.AIR) {
        this.swapCells(wx, wy, cell, wx + dx, wy, side, originX, originY, width, parity);
      }
    }
  }

  private spawnLightning(startX: number, startY: number, parity: number): void {
    let lx = startX;
    let ly = startY;
    this.pushEvent('lightning', startX, startY, 0.9);
    for (let step = 0; step < 96; step++) {
      if (!this.chunks.isInBounds(lx, ly)) break;
      const cur = this.chunks.getCell(lx, ly);
      const curMat = cur & 0xff;
      if (curMat === Mat.AIR || MAT_STATE[curMat] === StateKind.GAS) {
        this.chunks.setCell(lx, ly, packCell(Mat.SPARK, 1100, hashVariant(lx, ly), 0, 0, parity));
      } else {
        // Strike target: electrify conductors, shatter/heat terrain
        if (MAT_ELECTRIC[curMat] > 0) {
          this.chunks.setCell(lx, ly, setState(setTempC(cur, getTempC(cur) + 180), 4));
        } else {
          this.explodeAt(lx, ly, 5, true, 0);
        }
        break;
      }
      ly++;
      if ((this.randU32() & 3) === 0) {
        lx += (this.randU32() & 1) === 0 ? -1 : 1;
      }
    }
  }

  private stepWeather(
    weather: WeatherType,
    originX: number,
    originY: number,
    width: number,
    height: number,
    parity: number
  ): void {
    if (weather === 'clear') return;

    const minY = Math.max(originY + 2, Y_EXOSPHERE + 1);
    const maxY = Math.min(minY + 22, Y_SEA_LEVEL - 40, originY + height - 2);
    if (minY > maxY) return;
    const spanY = maxY - minY + 1;

    if (weather === 'rain' || weather === 'storm') {
      const drops = weather === 'storm' ? 16 : 8;
      for (let i = 0; i < drops; i++) {
        const wx = originX + (this.randU32() % width);
        const wy = minY + (this.randU32() % spanY);
        if (
          (this.chunks.getCell(wx, wy) & 0xff) === Mat.AIR &&
          (this.chunks.getCell(wx, wy - 1) & 0xff) === Mat.AIR
        ) {
          this.chunks.setCell(wx, wy, packCell(Mat.WATER, 16, hashVariant(wx, wy), 0, 3, parity));
        }
      }

      if (weather === 'storm' && this.randFloat() < 0.015) {
        const margin = Math.min(32, width >> 2);
        const usableW = Math.max(1, width - margin * 2);
        const sx = originX + margin + (this.randU32() % usableW);
        let ty = originY + Math.floor(height * 0.7);
        for (let y = minY; y < originY + height - 2; y++) {
          const m = this.chunks.getCell(sx, y) & 0xff;
          if (m !== Mat.AIR && MAT_STATE[m] !== StateKind.GAS && MAT_STATE[m] !== StateKind.ENERGY) {
            ty = y;
            break;
          }
        }
        const jitterX = ((this.randU32() % 41) | 0) - 20;
        this.applyLightningBolt(sx, minY, sx + jitterX, ty, 1.0, 1);
      }
      return;
    }

    if (weather === 'snow') {
      const flakes = 10;
      for (let i = 0; i < flakes; i++) {
        const wx = originX + (this.randU32() % width);
        const wy = minY + (this.randU32() % spanY);
        if (
          (this.chunks.getCell(wx, wy) & 0xff) === Mat.AIR &&
          (this.chunks.getCell(wx, wy - 1) & 0xff) === Mat.AIR
        ) {
          this.chunks.setCell(wx, wy, packCell(Mat.SNOW, -6, hashVariant(wx, wy), 0, 3, parity));
        }
      }
    }
  }

  private stepEmber(
    wx: number,
    wy: number,
    cell: number,
    originX: number,
    originY: number,
    width: number,
    parity: number
  ): void {
    let temp = getTempC(cell);
    let quenched = false;

    // Check immediate neighbors for water/ice/snow drenching
    for (let i = 0; i < 4; i++) {
      const nx = wx + DX4[i];
      const ny = wy + DY4[i];
      if (!this.chunks.isInBounds(nx, ny)) continue;
      const nCell = this.chunks.getCell(nx, ny);
      const nMat = nCell & 0xff;
      if (nMat === Mat.WATER || nMat === Mat.ICE) {
        temp -= 160;
        quenched = true;
      } else if (nMat === Mat.SNOW) {
        temp -= 120;
        quenched = true;
      }
    }

    if (temp <= 40) {
      this.chunks.setCell(wx, wy, packCell(Mat.HARDWOOD, Math.min(temp, 35), getVariant(cell), 0, 0, parity));
      return;
    }

    if (quenched) {
      this.chunks.setCell(wx, wy, setTempC(cell, temp));
      return;
    }

    if (temp > 120) {
      // Maintain cozy ember glow around 420°C
      if (temp < 420) {
        temp = Math.min(420, temp + 24);
        this.chunks.setCell(wx, wy, setTempC(cell, temp));
      }

      // Gently warm immediate neighbors & melt nearby fallen snow
      for (let oy = -2; oy <= 2; oy++) {
        for (let ox = -2; ox <= 2; ox++) {
          if (ox === 0 && oy === 0) continue;
          const nx = wx + ox;
          const ny = wy + oy;
          if (!this.chunks.isInBounds(nx, ny)) continue;
          const nCell = this.chunks.getCell(nx, ny);
          const nMat = nCell & 0xff;
          if (nMat === Mat.AIR || nMat === Mat.EMBER) continue;
          const manhattan = Math.abs(ox) + Math.abs(oy);
          if (manhattan === 1 || nMat === Mat.SNOW) {
            const nt = getTempC(nCell);
            if (nt < 60) {
              this.chunks.setCell(nx, ny, setTempC(nCell, nt + (nMat === Mat.SNOW ? 10 : 4)));
            }
          }
        }
      }

      // Occasionally emit a flickering campfire flame or smoke puff directly above
      if (this.chunks.isInBounds(wx, wy - 1) && (this.chunks.getCell(wx, wy - 1) & 0xff) === Mat.AIR) {
        const r = this.randFloat();
        if (r < 0.08) {
          const life = 2 + (this.randU32() % 3); // 2..4 short cozy flame
          this.chunks.setCell(wx, wy - 1, packCell(Mat.FIRE, 540, hashVariant(wx, wy - 1), life, 0, parity));
          this.markMoved(wx - originX, wy - 1 - originY, width);
        } else if (r < 0.11) {
          this.chunks.setCell(wx, wy - 1, packCell(Mat.SMOKE, 85, hashVariant(wx, wy - 1), 0, 0, parity));
          this.markMoved(wx - originX, wy - 1 - originY, width);
        }
      }
    }
  }

  private stepEnergy(
    wx: number,
    wy: number,
    cell: number,
    mat: number,
    grav: number,
    originX: number,
    originY: number,
    width: number,
    parity: number
  ): void {
    const life = getState(cell);

    if (mat === Mat.SPARK) {
      if (life === 2) {
        this.chunks.setCell(wx, wy, 0);
        return;
      }
      // High-charge lightning sparks (state 3..7) count down cleanly to 2 so bolts flash visibly;
      // regular sparks (state 0..1) count up 0 -> 1 -> 2 -> vanish.
      const nextLife = life > 2 ? life - 1 : life + 1;
      const next = setState(cell, nextLife);
      if (life > 2) {
        this.chunks.setCell(wx, wy, next);
        return;
      }
      const nx = wx + (((this.randU32() % 3) | 0) - 1);
      const ny = wy + (((this.randU32() % 3) | 0) - 1);
      if (this.chunks.isInBounds(nx, ny) && (this.chunks.getCell(nx, ny) & 0xff) === Mat.AIR) {
        this.swapCells(wx, wy, next, nx, ny, 0, originX, originY, width, parity);
      } else {
        this.chunks.setCell(wx, wy, next);
      }
      return;
    }

    // FIRE behavior: age & decay into SMOKE/AIR, flicker upward, ignite flammables
    if (mat === Mat.FIRE) {
      const nextLife = this.randFloat() < 0.35 ? life + 1 : life;
      if (nextLife >= 7) {
        const decayCell =
          this.randFloat() < 0.4
            ? packCell(Mat.SMOKE, 95, hashVariant(wx, wy), 0, 0, parity)
            : 0;
        this.chunks.setCell(wx, wy, decayCell);
        return;
      }

      const aged = setState(cell, nextLife);
      const riseDy = grav < 0 ? 1 : -1;
      const dx = ((this.randU32() % 3) | 0) - 1;
      const nx = wx + dx;
      const ny = wy + riseDy;
      if (grav !== 0 && this.chunks.isInBounds(nx, ny) && (this.chunks.getCell(nx, ny) & 0xff) === Mat.AIR) {
        this.swapCells(wx, wy, aged, nx, ny, 0, originX, originY, width, parity);
      } else {
        this.chunks.setCell(wx, wy, aged);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Hardness-scaled Explosions (Sandboxels logarithmic hardness reduction)
  // ---------------------------------------------------------------------------

  explodeAt(
    cx: number,
    cy: number,
    radius: number,
    heat: boolean,
    stage: EvolutionStage = 0
  ): void {
    const r = Math.max(1, radius);
    const numRays = Math.max(24, Math.ceil(2 * Math.PI * r * 1.5));
    const baseDamage = 1.15 + stage * 0.45 + r * 0.04;
    const parity = this.tick & 1;

    for (let i = 0; i < numRays; i++) {
      const angle = (i / numRays) * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      let damage = baseDamage;

      for (let dist = 0; dist <= r; dist += 0.6) {
        const wx = Math.round(cx + cosA * dist);
        const wy = Math.round(cy + sinA * dist);
        if (!this.chunks.isInBounds(wx, wy)) break;

        const cell = this.chunks.getCell(wx, wy);
        const mat = cell & 0xff;
        const falloff = 1 - dist / (r + 0.5);

        if (mat === Mat.AIR) {
          if (heat && dist < r * 0.65 && this.randFloat() < 0.25 * falloff) {
            this.chunks.setCell(wx, wy, packCell(Mat.FIRE, 950, hashVariant(wx, wy), 1, 0, parity));
          }
          continue;
        }

        // Bedrock resists everything except Ascended Stage 3 at high blast power
        if (mat === Mat.BEDROCK) {
          if (stage >= 3 && r >= 16 && dist < r * 0.45) {
            const effHardness = 0.84;
            damage *= Math.pow(1 - effHardness, effHardness);
            if (damage > 0.35) {
              const cracked = dist < r * 0.28 ? 0 : packCell(Mat.OBSIDIAN, 1100, hashVariant(wx, wy), 0, 0, parity);
              this.chunks.setCell(wx, wy, cracked);
              continue;
            }
          }
          break;
        }

        const hardness = MAT_HARDNESS[mat];
        // Sandboxels logarithmic hardness reduction
        damage *= Math.pow(1 - hardness, hardness);
        const effective = damage * (0.35 + 0.65 * falloff);

        if (effective > hardness * 0.52) {
          const isRim = dist > r * 0.72;
          if (isRim && MAT_BREAK_INTO[mat] !== Mat.AIR && this.randFloat() < 0.45) {
            const debrisMat = MAT_BREAK_INTO[mat];
            const debrisTemp = heat ? Math.min(MAX_TEMP_C, getTempC(cell) + 450 * falloff) : getTempC(cell);
            this.chunks.setCell(wx, wy, packCell(debrisMat, debrisTemp, hashVariant(wx, wy), 0, 3, parity));
          } else if (heat && this.randFloat() < 0.35 * falloff) {
            this.chunks.setCell(wx, wy, packCell(Mat.FIRE, 1050, hashVariant(wx, wy), 0, 0, parity));
          } else {
            this.chunks.setCell(wx, wy, 0);
          }
        } else {
          if (heat) {
            this.chunks.setCell(wx, wy, setTempC(cell, getTempC(cell) + 380 * falloff));
          }
          break;
        }
      }
    }

    this.pushEvent('explosion', cx, cy, Math.min(1, r / 24));
  }

  // ---------------------------------------------------------------------------
  // Sandbox Tools
  // ---------------------------------------------------------------------------

  applyBrush(
    x: number,
    y: number,
    radius: number,
    mat: Mat,
    shape: 'circle' | 'square' = 'circle',
    density = 1
  ): void {
    const cx = Math.round(x);
    const cy = Math.round(y);
    const r = Math.max(0, Math.round(radius));
    const r2 = r * r;
    const defaultTemp = MAT_DEFAULT_TEMP[mat];
    const parity = this.tick & 1;

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (shape === 'circle' && dx * dx + dy * dy > r2) continue;
        if (density < 1 && this.randFloat() > density) continue;
        const wx = cx + dx;
        const wy = cy + dy;
        if (!this.chunks.isInBounds(wx, wy)) continue;
        const cell = mat === Mat.AIR ? 0 : packCell(mat, defaultTemp, hashVariant(wx, wy), 0, 0, parity);
        this.chunks.setCell(wx, wy, cell);
      }
    }
  }

  applyLine(x0: number, y0: number, x1: number, y1: number, radius: number, mat: Mat): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / Math.max(1, radius * 0.5)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.applyBrush(x0 + dx * t, y0 + dy * t, radius, mat, 'circle', 1);
    }
  }

  applyRect(x0: number, y0: number, x1: number, y1: number, mat: Mat, filled: boolean): void {
    const minX = Math.round(Math.min(x0, x1));
    const maxX = Math.round(Math.max(x0, x1));
    const minY = Math.round(Math.min(y0, y1));
    const maxY = Math.round(Math.max(y0, y1));
    const defaultTemp = MAT_DEFAULT_TEMP[mat];
    const parity = this.tick & 1;

    for (let wy = minY; wy <= maxY; wy++) {
      for (let wx = minX; wx <= maxX; wx++) {
        if (!filled && wx !== minX && wx !== maxX && wy !== minY && wy !== maxY) continue;
        if (!this.chunks.isInBounds(wx, wy)) continue;
        const cell = mat === Mat.AIR ? 0 : packCell(mat, defaultTemp, hashVariant(wx, wy), 0, 0, parity);
        this.chunks.setCell(wx, wy, cell);
      }
    }
  }

  applyFlood(x: number, y: number, mat: Mat, maxCells = 4096): void {
    const sx = Math.round(x);
    const sy = Math.round(y);
    if (!this.chunks.isInBounds(sx, sy)) return;

    const targetMat = this.chunks.getCell(sx, sy) & 0xff;
    if (targetMat === mat) return;

    const { originX, originY, width, height } = this.chunks.getOrigin();
    this.ensureScratchSize(width, height);

    this.floodStamp++;
    if (this.floodStamp >= 65535) {
      this.floodVisited.fill(0);
      this.floodStamp = 1;
    }
    const fStamp = this.floodStamp;
    const limit = Math.min(maxCells, MAX_FLOOD_QUEUE);
    const defaultTemp = MAT_DEFAULT_TEMP[mat];
    const parity = this.tick & 1;

    let head = 0;
    let tail = 0;
    this.floodQueueX[tail] = sx;
    this.floodQueueY[tail] = sy;
    tail++;
    this.floodVisited[(sy - originY) * width + (sx - originX)] = fStamp;

    let filled = 0;
    while (head < tail && filled < limit) {
      const cx = this.floodQueueX[head];
      const cy = this.floodQueueY[head];
      head++;

      const cell = mat === Mat.AIR ? 0 : packCell(mat, defaultTemp, hashVariant(cx, cy), 0, 0, parity);
      this.chunks.setCell(cx, cy, cell);
      filled++;

      for (let i = 0; i < 4; i++) {
        const nx = cx + DX4[i];
        const ny = cy + DY4[i];
        const lx = nx - originX;
        const ly = ny - originY;
        if (lx < 0 || ly < 0 || lx >= width || ly >= height) continue;
        const vIdx = ly * width + lx;
        if (this.floodVisited[vIdx] === fStamp) continue;
        if ((this.chunks.getCell(nx, ny) & 0xff) !== targetMat) continue;
        this.floodVisited[vIdx] = fStamp;
        if (tail < MAX_FLOOD_QUEUE) {
          this.floodQueueX[tail] = nx;
          this.floodQueueY[tail] = ny;
          tail++;
        }
      }
    }
  }

  /**
   * Thermal Inversion Pulse: reflects each cell's temperature about the local mean, so hot
   * pockets freeze while cold pockets heat. Reuses the existing phase-transition machinery
   * on the next tick rather than duplicating melt/freeze rules.
   */
  applyThermalInversion(
    x: number,
    y: number,
    radius: number,
    power: number,
    stage: number
  ): void {
    const cx = Math.round(x);
    const cy = Math.round(y);
    const r = Math.max(4, Math.round(radius));
    const r2 = r * r;

    // Local mean temperature seeds the reflection axis.
    let sum = 0;
    let count = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const wx = cx + dx;
        const wy = cy + dy;
        if (!this.chunks.isInBounds(wx, wy)) continue;
        const cell = this.chunks.getCell(wx, wy);
        if ((cell & 0xff) === Mat.AIR) continue;
        sum += getTempC(cell);
        count++;
      }
    }
    if (count === 0) return;
    const pivot = sum / count;

    // `power` and `stage` scale how completely the gradient is mirrored.
    const mirror = Math.min(1, 0.55 + power * 0.3 + stage * 0.05);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const wx = cx + dx;
        const wy = cy + dy;
        if (!this.chunks.isInBounds(wx, wy)) continue;
        const cell = this.chunks.getCell(wx, wy);
        if ((cell & 0xff) === Mat.AIR) continue;
        const falloff = 1 - Math.sqrt(d2) / (r + 1);
        const temp = getTempC(cell);
        const inverted = pivot + (pivot - temp) * mirror * (0.45 + 0.55 * falloff);
        this.chunks.setCell(wx, wy, setTempC(cell, inverted));
      }
    }

    this.pushEvent('boil', x, y, 0.4);
  }

  applyThermalBrush(x: number, y: number, radius: number, deltaTemp: number): void {
    const cx = Math.round(x);
    const cy = Math.round(y);
    const r = Math.max(1, Math.round(radius));
    const r2 = r * r;

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const wx = cx + dx;
        const wy = cy + dy;
        if (!this.chunks.isInBounds(wx, wy)) continue;
        const cell = this.chunks.getCell(wx, wy);
        const mat = cell & 0xff;
        if (mat === Mat.AIR) continue;
        const falloff = 1 - Math.sqrt(d2) / (r + 1);
        const nextTemp = getTempC(cell) + deltaTemp * (0.4 + 0.6 * falloff);
        this.chunks.setCell(wx, wy, setTempC(cell, nextTemp));
      }
    }
  }

  applyWindBrush(x: number, y: number, radius: number, vx: number, vy: number): void {
    const mag = Math.hypot(vx, vy);
    if (mag < 0.01) return;
    const nx = vx / mag;
    const ny = vy / mag;
    const pushSteps = Math.max(1, Math.min(6, Math.round(mag)));
    this.displaceCircle(Math.round(x), Math.round(y), Math.round(radius), nx, ny, pushSteps);
  }

  addGravityFlipZone(x: number, y: number, radius: number, durationTicks: number): void {
    const r = Math.max(4, radius);
    if (this.gravityZones.length >= MAX_GRAVITY_ZONES) {
      this.gravityZones.shift();
    }
    this.gravityZones.push({
      x,
      y,
      radius: r,
      r2: r * r,
      remainingTicks: Math.max(1, durationTicks),
    });
  }

  // ---------------------------------------------------------------------------
  // Superhuman Powers
  // ---------------------------------------------------------------------------

  applyRayHeat(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    power: number,
    stage: EvolutionStage
  ): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) return;

    const steps = Math.ceil(dist * 1.5);
    const stepX = dx / steps;
    const stepY = dy / steps;
    const heatAmount = 160 * power * (1 + stage * 0.55);
    let penetration = 1.0 + stage * 1.5 + power * 0.8;
    const parity = this.tick & 1;

    for (let i = 0; i <= steps; i++) {
      const wx = Math.round(x0 + stepX * i);
      const wy = Math.round(y0 + stepY * i);
      if (!this.chunks.isInBounds(wx, wy)) break;

      const cell = this.chunks.getCell(wx, wy);
      const mat = cell & 0xff;
      if (mat === Mat.AIR) continue;

      if (mat === Mat.BEDROCK) {
        if (stage >= 3 && power >= 1.5) {
          this.chunks.setCell(wx, wy, setTempC(cell, getTempC(cell) + heatAmount * 0.3));
        }
        break;
      }

      const nextTemp = getTempC(cell) + heatAmount;
      this.chunks.setCell(wx, wy, setTempC(cell, nextTemp));

      // Heat 1-cell halo so heat vision melts cleanly through thin sheets
      for (let k = 0; k < 4; k++) {
        const hx = wx + DX4[k];
        const hy = wy + DY4[k];
        if (!this.chunks.isInBounds(hx, hy)) continue;
        const hCell = this.chunks.getCell(hx, hy);
        if ((hCell & 0xff) !== Mat.AIR) {
          this.chunks.setCell(hx, hy, setTempC(hCell, getTempC(hCell) + heatAmount * 0.45));
        }
      }

      if (mat === Mat.NATURAL_GAS) {
        this.explodeAt(wx, wy, 12, true, stage);
        break;
      }

      const hardness = MAT_HARDNESS[mat];
      if (MAT_STATE[mat] === StateKind.SOLID || MAT_STATE[mat] === StateKind.POWDER) {
        penetration -= hardness * 0.85 + 0.15;
        if (nextTemp > 1900 && hardness < 0.4 + stage * 0.18) {
          this.chunks.setCell(wx, wy, packCell(Mat.FIRE, 1400, hashVariant(wx, wy), 0, 0, parity));
        }
        if (penetration <= 0) break;
      } else if (mat === Mat.WATER && (this.randU32() & 7) === 0) {
        this.pushEvent('boil', wx, wy, 0.5);
      }
    }
  }

  applyBeam(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    width: number,
    power: number,
    stage: EvolutionStage
  ): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) return;

    const halfW = Math.max(1, Math.round(width * 0.5));
    const ux = dx / dist;
    const uy = dy / dist;
    const px = -uy;
    const py = ux;
    const steps = Math.ceil(dist);
    const parity = this.tick & 1;

    for (let s = 0; s <= steps; s++) {
      const bx = x0 + ux * s;
      const by = y0 + uy * s;

      for (let w = -halfW; w <= halfW; w++) {
        const wx = Math.round(bx + px * w);
        const wy = Math.round(by + py * w);
        if (!this.chunks.isInBounds(wx, wy)) continue;

        const cell = this.chunks.getCell(wx, wy);
        const mat = cell & 0xff;
        const edgeRatio = Math.abs(w) / (halfW + 0.5);

        if (mat === Mat.AIR) {
          if (edgeRatio > 0.7 && this.randFloat() < 0.15) {
            this.chunks.setCell(wx, wy, packCell(Mat.SPARK, 1400, hashVariant(wx, wy), 0, 0, parity));
          }
          continue;
        }

        if (mat === Mat.BEDROCK) {
          if (stage >= 3 && power >= 2.0 && edgeRatio < 0.45) {
            this.chunks.setCell(wx, wy, packCell(Mat.OBSIDIAN, 1500, hashVariant(wx, wy), 0, 0, parity));
          }
          continue;
        }

        const hardness = MAT_HARDNESS[mat];
        const beamForce = power * (1.2 + stage * 0.55) * (1 - edgeRatio * 0.5);
        if (beamForce > hardness * 0.95) {
          if (edgeRatio > 0.72 && this.randFloat() < 0.45) {
            this.chunks.setCell(wx, wy, packCell(Mat.FIRE, 1500, hashVariant(wx, wy), 0, 0, parity));
          } else {
            this.chunks.setCell(wx, wy, 0);
          }
        } else {
          this.chunks.setCell(wx, wy, setTempC(cell, getTempC(cell) + 850 * power * (1 - edgeRatio * 0.5)));
        }
      }
    }

    this.pushEvent('explosion', x1, y1, Math.min(1, (width * power) / 20));
  }

  applyCryoCone(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    range: number,
    spread: number,
    power: number
  ): void {
    const dirLen = Math.hypot(dirX, dirY);
    if (dirLen < 0.001) return;
    const ux = dirX / dirLen;
    const uy = dirY / dirLen;
    const cosLimit = Math.cos(Math.max(0.08, spread));
    const r = Math.max(4, Math.round(range));
    const r2 = r * r;
    const cx = Math.round(x);
    const cy = Math.round(y);
    const parity = this.tick & 1;

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 === 0 || d2 > r2) continue;
        const dist = Math.sqrt(d2);
        const dot = (dx * ux + dy * uy) / dist;
        if (dot < cosLimit) continue;

        const wx = cx + dx;
        const wy = cy + dy;
        if (!this.chunks.isInBounds(wx, wy)) continue;

        const cell = this.chunks.getCell(wx, wy);
        const mat = cell & 0xff;
        const falloff = 1 - dist / (r + 1);

        if (mat === Mat.AIR) {
          if (this.randFloat() < 0.025 * power * falloff) {
            this.chunks.setCell(wx, wy, packCell(Mat.SNOW, -35, hashVariant(wx, wy), 0, 3, parity));
          }
          continue;
        }

        if (mat === Mat.FIRE) {
          this.chunks.setCell(wx, wy, packCell(Mat.SMOKE, 10, hashVariant(wx, wy), 0, 0, parity));
          continue;
        }

        const cooled = Math.max(-185, getTempC(cell) - 95 * power * (0.35 + 0.65 * falloff));
        if (mat === Mat.WATER && cooled <= 0) {
          this.chunks.setCell(wx, wy, packCell(Mat.ICE, cooled, hashVariant(wx, wy), 0, 0, parity));
        } else if (mat === Mat.MAGMA && cooled <= 700) {
          this.chunks.setCell(wx, wy, packCell(Mat.OBSIDIAN, cooled, hashVariant(wx, wy), 0, 0, parity));
        } else {
          this.chunks.setCell(wx, wy, setTempC(cell, cooled));
        }
      }
    }
  }

  applyWindCone(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    range: number,
    spread: number,
    power: number
  ): void {
    const dirLen = Math.hypot(dirX, dirY);
    if (dirLen < 0.001) return;
    const ux = dirX / dirLen;
    const uy = dirY / dirLen;
    const cosLimit = Math.cos(Math.max(0.1, spread));
    const r = Math.max(4, Math.round(range));
    const r2 = r * r;
    const cx = Math.round(x);
    const cy = Math.round(y);
    const pushDist = Math.max(2, Math.min(8, Math.round(3 * power)));
    const parity = this.tick & 1;

    // Scan from far edge back toward emitter so pushed cells don't collide with unmoved cells
    for (let dist = r; dist >= 1; dist--) {
      const halfArc = Math.ceil(dist * Math.sin(Math.min(Math.PI * 0.48, spread)));
      for (let side = -halfArc; side <= halfArc; side++) {
        const wx = Math.round(cx + ux * dist - uy * side);
        const wy = Math.round(cy + uy * dist + ux * side);
        const dx = wx - cx;
        const dy = wy - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 === 0 || d2 > r2) continue;
        if ((dx * ux + dy * uy) / Math.sqrt(d2) < cosLimit) continue;
        if (!this.chunks.isInBounds(wx, wy)) continue;

        const cell = this.chunks.getCell(wx, wy);
        const mat = cell & 0xff;
        if (mat === Mat.AIR) continue;
        const kind = MAT_STATE[mat];
        if (kind === StateKind.SOLID) continue;

        const step = Math.max(1, Math.round(pushDist * (1 - dist / (r + 2))));
        const tx = Math.round(wx + ux * step);
        const ty = Math.round(wy + uy * step);
        if (this.chunks.isInBounds(tx, ty) && isGasOrEmpty(this.chunks.getCell(tx, ty) & 0xff)) {
          const dst = this.chunks.getCell(tx, ty);
          this.chunks.setCell(tx, ty, setParity(setFlow(cell, 3), parity));
          this.chunks.setCell(wx, wy, dst);
        }
      }
    }
  }

  applyShockwave(
    x: number,
    y: number,
    radius: number,
    power: number,
    heat: boolean,
    stage: EvolutionStage
  ): void {
    const cx = Math.round(x);
    const cy = Math.round(y);
    const r = Math.max(3, Math.round(radius));
    const r2 = r * r;
    const parity = this.tick & 1;
    let shattered = false;
    let splashed = false;

    // Outward radial sweep (outer ring first) to push fluids/powders cleanly outward
    for (let ring = r; ring >= 1; ring--) {
      const circum = Math.max(12, Math.ceil(2 * Math.PI * ring));
      for (let i = 0; i < circum; i++) {
        const angle = (i / circum) * Math.PI * 2;
        const ux = Math.cos(angle);
        const uy = Math.sin(angle);
        const wx = Math.round(cx + ux * ring);
        const wy = Math.round(cy + uy * ring);
        if (!this.chunks.isInBounds(wx, wy)) continue;

        const cell = this.chunks.getCell(wx, wy);
        const mat = cell & 0xff;
        if (mat === Mat.AIR) continue;

        const kind = MAT_STATE[mat];
        const falloff = 1 - ring / (r + 1);

        // Shatter brittle solids (glass, ice, quartz, leaves)
        if (
          kind === StateKind.SOLID &&
          (mat === Mat.GLASS ||
            mat === Mat.ICE ||
            mat === Mat.QUARTZ ||
            mat === Mat.LEAVES ||
            mat === Mat.WILDFLOWER ||
            (MAT_HARDNESS[mat] < 0.35 + stage * 0.14 && power > 1.2 && falloff > 0.35))
        ) {
          const broken = MAT_BREAK_INTO[mat];
          this.chunks.setCell(
            wx,
            wy,
            broken === Mat.AIR ? 0 : packCell(broken, getTempC(cell), hashVariant(wx, wy), 0, 3, parity)
          );
          shattered = true;
          continue;
        }

        if (kind !== StateKind.SOLID) {
          const push = Math.max(2, Math.round((3 + power * 3) * (0.35 + 0.65 * falloff)));
          const tx = Math.round(wx + ux * push);
          const ty = Math.round(wy + uy * push);
          if (this.chunks.isInBounds(tx, ty) && isGasOrEmpty(this.chunks.getCell(tx, ty) & 0xff)) {
            const dst = this.chunks.getCell(tx, ty);
            const moved = heat ? setTempC(cell, getTempC(cell) + 220 * falloff) : cell;
            this.chunks.setCell(tx, ty, setParity(setFlow(moved, 3), parity));
            this.chunks.setCell(wx, wy, dst);
            if (kind === StateKind.LIQUID) splashed = true;
          }
        }
      }
    }

    if (heat || stage >= 2) {
      this.explodeAt(cx, cy, Math.max(3, r * (heat ? 0.55 : 0.35)), heat, stage);
    } else {
      if (shattered) this.pushEvent('shatter', cx, cy, Math.min(1, power * 0.5));
      if (splashed) this.pushEvent('splash', cx, cy, Math.min(1, power * 0.5));
    }
    void r2;
  }

  applyAura(x: number, y: number, radius: number, power: number, stage: EvolutionStage): void {
    const cx = Math.round(x);
    const cy = Math.round(y);
    const r = Math.max(3, Math.round(radius));
    const r2 = r * r;
    const parity = this.tick & 1;

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 === 0 || d2 > r2) continue;
        const wx = cx + dx;
        const wy = cy + dy;
        if (!this.chunks.isInBounds(wx, wy)) continue;

        const cell = this.chunks.getCell(wx, wy);
        const mat = cell & 0xff;
        if (mat === Mat.AIR || mat === Mat.BEDROCK) continue;

        const dist = Math.sqrt(d2);
        const ux = dx / dist;
        const uy = dy / dist;
        const kind = MAT_STATE[mat];

        if (kind === StateKind.SOLID) {
          // Earth boring at Awakened+ stages or high power
          const maxBoreHardness = stage >= 1 ? 0.25 + stage * 0.22 : 0.15 * power;
          if (MAT_HARDNESS[mat] <= maxBoreHardness) {
            const broken = MAT_BREAK_INTO[mat];
            const tx = Math.round(cx + ux * (r + 2));
            const ty = Math.round(cy + uy * (r + 2));
            this.chunks.setCell(wx, wy, 0);
            if (broken !== Mat.AIR && this.chunks.isInBounds(tx, ty) && (this.chunks.getCell(tx, ty) & 0xff) === Mat.AIR) {
              this.chunks.setCell(tx, ty, packCell(broken, getTempC(cell), hashVariant(tx, ty), 0, 3, parity));
            }
          }
          continue;
        }

        // Repel liquids, powders, gases outside the forcefield bubble (dry ocean pockets!)
        const tx = Math.round(cx + ux * (r + 2));
        const ty = Math.round(cy + uy * (r + 2));
        if (this.chunks.isInBounds(tx, ty)) {
          const tMat = this.chunks.getCell(tx, ty) & 0xff;
          if (tMat === Mat.AIR || MAT_STATE[tMat] === StateKind.GAS) {
            this.chunks.setCell(tx, ty, setParity(setFlow(cell, 3), parity));
            this.chunks.setCell(wx, wy, 0);
          } else if (kind === StateKind.LIQUID && dist < r * 0.75) {
            // Keep inner bubble clear even underwater
            this.chunks.setCell(wx, wy, 0);
          }
        }
      }
    }
  }

  applyWake(x: number, y: number, vx: number, vy: number, radius: number, power: number): void {
    const speed = Math.hypot(vx, vy);
    if (speed < 0.5) return;
    const ux = vx / speed;
    const uy = vy / speed;
    const push = Math.max(1, Math.min(5, Math.round(speed * 0.2 * power)));
    this.displaceCircle(Math.round(x), Math.round(y), Math.max(2, Math.round(radius)), ux, uy, push);
  }

  applyPebbleLift(x: number, y: number, radius: number, strength: number): void {
    const cx = Math.round(x);
    const cy = Math.round(y);
    const r = Math.max(3, Math.round(radius));
    const r2 = r * r;
    const lift = Math.max(1, Math.min(3, Math.round(strength)));
    const parity = this.tick & 1;

    // Scan top-to-bottom so lifted pebbles move cleanly upward into air
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        if (this.randFloat() > 0.12 * strength) continue;
        const wx = cx + dx;
        const wy = cy + dy;
        if (!this.chunks.isInBounds(wx, wy) || !this.chunks.isInBounds(wx, wy - lift)) continue;
        const cell = this.chunks.getCell(wx, wy);
        const mat = cell & 0xff;
        if (mat === Mat.AIR) continue;
        const kind = MAT_STATE[mat];
        if (kind !== StateKind.POWDER && mat !== Mat.TOPSOIL && mat !== Mat.GRASS) continue;
        if ((this.chunks.getCell(wx, wy - 1) & 0xff) !== Mat.AIR) continue;
        if ((this.chunks.getCell(wx, wy - lift) & 0xff) === Mat.AIR) {
          const pebbleMat = kind === StateKind.POWDER ? mat : Mat.GRAVEL;
          this.chunks.setCell(wx, wy - lift, packCell(pebbleMat, getTempC(cell), hashVariant(wx, wy), 0, 3, parity));
          this.chunks.setCell(wx, wy, 0);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Telekinesis Grip, Meteor Core Compression & Projectile Impact
  // ---------------------------------------------------------------------------

  updateTelekinesisGrip(
    x: number,
    y: number,
    radius: number,
    targetX: number,
    targetY: number,
    compress: boolean,
    power: number,
    stage: EvolutionStage
  ): void {
    this.tkStage = stage;

    // Scoop matter when starting a new grip
    if (this.tkCount === 0) {
      const cx = Math.round(x);
      const cy = Math.round(y);
      const r = Math.max(2, Math.round(radius));
      const r2 = r * r;
      const maxHardness = 0.45 + stage * 0.18 + power * 0.12;
      let count = 0;

      for (let dy = -r; dy <= r && count < MAX_TK_CELLS; dy++) {
        for (let dx = -r; dx <= r && count < MAX_TK_CELLS; dx++) {
          if (dx * dx + dy * dy > r2) continue;
          const wx = cx + dx;
          const wy = cy + dy;
          if (!this.chunks.isInBounds(wx, wy)) continue;
          const cell = this.chunks.getCell(wx, wy);
          const mat = cell & 0xff;
          if (mat === Mat.AIR || mat === Mat.BEDROCK) continue;
          if (MAT_HARDNESS[mat] > maxHardness) continue;

          this.tkMat[count] = mat;
          this.tkTemp[count] = getTempC(cell);
          this.tkOx[count] = dx;
          this.tkOy[count] = dy;
          count++;
          this.chunks.setCell(wx, wy, 0);
        }
      }

      this.tkCount = count;
      this.tkX = x;
      this.tkY = y;
      this.tkCompressed = 0;
      return;
    }

    // Smoothly track target cursor position
    this.tkX += (targetX - this.tkX) * 0.35;
    this.tkY += (targetY - this.tkY) * 0.35;

    // E key Meteor Core compression: compact offsets into dense incandescent core
    if (compress) {
      this.tkCompressed = Math.min(1, this.tkCompressed + 0.025 * Math.max(0.8, power));
      const shrink = 0.94;
      const heatStep = 35 * Math.max(0.8, power);
      for (let i = 0; i < this.tkCount; i++) {
        this.tkOx[i] *= shrink;
        this.tkOy[i] *= shrink;
        const nextT = Math.min(2400, this.tkTemp[i] + heatStep);
        this.tkTemp[i] = nextT;
        if (this.tkCompressed > 0.65 && this.tkMat[i] !== Mat.MAGMA && nextT > 1250) {
          this.tkMat[i] = Mat.MAGMA;
        }
      }
    }
  }

  releaseTelekinesis(vx: number, vy: number, isMeteor: boolean, power: number): void {
    if (this.tkCount === 0) return;

    // Find a free projectile slot (or reuse the oldest)
    let slot = this.projectiles[0];
    for (let i = 0; i < this.projectiles.length; i++) {
      if (!this.projectiles[i].active) {
        slot = this.projectiles[i];
        break;
      }
      if (this.projectiles[i].age > slot.age) {
        slot = this.projectiles[i];
      }
    }

    const meteor = isMeteor || this.tkCompressed >= 0.45;
    slot.active = true;
    slot.x = this.tkX;
    slot.y = this.tkY;
    slot.vx = vx;
    slot.vy = vy;
    slot.isMeteor = meteor;
    slot.power = Math.max(1, power);
    slot.stage = this.tkStage;
    slot.count = this.tkCount;
    slot.radius = Math.max(3, Math.sqrt(this.tkCount / Math.PI) * (meteor ? 0.65 : 1.0));
    slot.age = 0;
    slot.mats.set(this.tkMat.subarray(0, this.tkCount));
    slot.temps.set(this.tkTemp.subarray(0, this.tkCount));
    slot.ox.set(this.tkOx.subarray(0, this.tkCount));
    slot.oy.set(this.tkOy.subarray(0, this.tkCount));

    this.tkCount = 0;
    this.tkCompressed = 0;
  }

  private stepProjectiles(): void {
    const parity = this.tick & 1;

    for (let p = 0; p < this.projectiles.length; p++) {
      const proj = this.projectiles[p];
      if (!proj.active) continue;

      proj.age++;
      const grav = getGravityAtY(proj.y);
      proj.vy += grav * 0.28;

      const speed = Math.hypot(proj.vx, proj.vy);
      const substeps = Math.max(1, Math.min(12, Math.ceil(speed)));
      const stepX = proj.vx / substeps;
      const stepY = proj.vy / substeps;
      let hit = false;

      for (let s = 0; s < substeps; s++) {
        proj.x += stepX;
        proj.y += stepY;
        const wx = Math.round(proj.x);
        const wy = Math.round(proj.y);

        if (!this.chunks.isInBounds(wx, wy)) {
          proj.active = false;
          break;
        }

        const cellMat = this.chunks.getCell(wx, wy) & 0xff;
        if (MAT_STATE[cellMat] === StateKind.SOLID || MAT_STATE[cellMat] === StateKind.POWDER) {
          hit = true;
          break;
        }
      }

      if (!proj.active) continue;

      if (hit || proj.age > 240) {
        const ix = Math.round(proj.x);
        const iy = Math.round(proj.y);

        if (proj.isMeteor || speed > 5) {
          const blastRadius = Math.min(
            38,
            Math.max(7, proj.radius * (proj.isMeteor ? 2.4 : 1.2) + proj.power * 2.5)
          );
          this.explodeAt(ix, iy, blastRadius, proj.isMeteor, proj.stage);
        }

        // Deposit remaining cluster cells around the impact crater
        for (let i = 0; i < proj.count; i++) {
          const dx = Math.round(proj.ox[i] + (this.randFloat() - 0.5) * 4);
          const dy = Math.round(proj.oy[i] + (this.randFloat() - 0.5) * 4);
          const wx = ix + dx;
          const wy = iy + dy;
          if (!this.chunks.isInBounds(wx, wy)) continue;
          const curMat = this.chunks.getCell(wx, wy) & 0xff;
          if (curMat === Mat.AIR || MAT_STATE[curMat] === StateKind.GAS || MAT_STATE[curMat] === StateKind.ENERGY) {
            const mat = proj.isMeteor && this.randFloat() < 0.35 ? Mat.MAGMA : proj.mats[i];
            const temp = proj.isMeteor ? Math.max(proj.temps[i], 1300) : proj.temps[i];
            this.chunks.setCell(wx, wy, packCell(mat, temp, hashVariant(wx, wy), 0, 3, parity));
          }
        }

        proj.active = false;
      }
    }
  }

  applyGravityWell(x: number, y: number, radius: number, strength: number, release: boolean): void {
    const cx = Math.round(x);
    const cy = Math.round(y);
    const r = Math.max(4, Math.round(radius));
    const r2 = r * r;
    const parity = this.tick & 1;

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 < 4 || d2 > r2) continue;
        const wx = cx + dx;
        const wy = cy + dy;
        if (!this.chunks.isInBounds(wx, wy)) continue;

        const cell = this.chunks.getCell(wx, wy);
        const mat = cell & 0xff;
        if (mat === Mat.AIR || mat === Mat.BEDROCK) continue;

        const kind = MAT_STATE[mat];
        if (kind === StateKind.SOLID) {
          // Tear loose weak earth/glass/leaves near the singularity core
          if (!release && d2 < r2 * 0.25 && MAT_HARDNESS[mat] < 0.35 * strength && this.randFloat() < 0.15) {
            const broken = MAT_BREAK_INTO[mat];
            if (broken !== Mat.AIR) {
              this.chunks.setCell(wx, wy, packCell(broken, getTempC(cell), hashVariant(wx, wy), 0, 3, parity));
            }
          }
          continue;
        }

        const dist = Math.sqrt(d2);
        const ux = dx / dist;
        const uy = dy / dist;
        const step = Math.max(1, Math.min(4, Math.round(strength * 2.2)));

        let tx: number;
        let ty: number;
        if (release) {
          // Explosive outward fling on release
          tx = Math.round(wx + ux * (step + 2));
          ty = Math.round(wy + uy * (step + 2));
        } else {
          // Inward orbital pull (radial + slight tangential swirl)
          const pullX = -ux * 0.85 - uy * 0.35;
          const pullY = -uy * 0.85 + ux * 0.35;
          tx = Math.round(wx + pullX * step);
          ty = Math.round(wy + pullY * step);
        }

        if (this.chunks.isInBounds(tx, ty) && isGasOrEmpty(this.chunks.getCell(tx, ty) & 0xff)) {
          const dst = this.chunks.getCell(tx, ty);
          this.chunks.setCell(tx, ty, setParity(setFlow(cell, 3), parity));
          this.chunks.setCell(wx, wy, dst);
        }
      }
    }

    if (release) {
      this.pushEvent('explosion', cx, cy, Math.min(1, strength * 0.45));
    }
  }

  // ---------------------------------------------------------------------------
  // 4 Ascended Superhuman Powers: Lightning, Earth Pillar, Solar Flare, Void Rift
  // ---------------------------------------------------------------------------

  applyLightningBolt(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    power: number,
    stage: EvolutionStage
  ): void {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    if (dist < 1) return;

    const parity = this.tick & 1;
    const effPower = Math.max(0.5, power);

    const buildMidpointPath = (
      ax: number,
      ay: number,
      bx: number,
      by: number,
      depth: number,
      maxJitter: number
    ): Array<{ x: number; y: number }> => {
      let pts: Array<{ x: number; y: number }> = [
        { x: ax, y: ay },
        { x: bx, y: by },
      ];
      let jitter = maxJitter;
      for (let d = 0; d < depth; d++) {
        const next: Array<{ x: number; y: number }> = [pts[0]];
        for (let i = 0; i < pts.length - 1; i++) {
          const p0 = pts[i];
          const p1 = pts[i + 1];
          const sdx = p1.x - p0.x;
          const sdy = p1.y - p0.y;
          const segLen = Math.hypot(sdx, sdy) || 1;
          const perpX = -sdy / segLen;
          const perpY = sdx / segLen;
          const disp = (this.randFloat() - 0.5) * 2 * jitter;
          next.push({
            x: (p0.x + p1.x) * 0.5 + perpX * disp,
            y: (p0.y + p1.y) * 0.5 + perpY * disp,
          });
          next.push(p1);
        }
        pts = next;
        jitter *= 0.52;
      }
      return pts;
    };

    const traceBoltPath = (pts: Array<{ x: number; y: number }>, isBranch: boolean): void => {
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const segSteps = Math.max(1, Math.ceil(Math.hypot(p1.x - p0.x, p1.y - p0.y)));
        for (let s = 0; s <= segSteps; s++) {
          const t = s / segSteps;
          const wx = Math.round(p0.x + (p1.x - p0.x) * t);
          const wy = Math.round(p0.y + (p1.y - p0.y) * t);
          if (!this.chunks.isInBounds(wx, wy)) continue;

          const cell = this.chunks.getCell(wx, wy);
          const mat = cell & 0xff;

          if (mat === Mat.NATURAL_GAS) {
            this.explodeAt(wx, wy, 12 + stage * 2, true, stage);
            continue;
          }

          if (mat === Mat.AIR || MAT_STATE[mat] === StateKind.GAS) {
            this.chunks.setCell(wx, wy, packCell(Mat.SPARK, 1100, hashVariant(wx, wy), 7, 0, parity));
          } else if (mat === Mat.SAND || mat === Mat.WET_SAND) {
            this.chunks.setCell(wx, wy, packCell(Mat.MOLTEN_GLASS, 1750, hashVariant(wx, wy), 0, 0, parity));
          } else if (
            mat === Mat.WATER ||
            mat === Mat.IRON ||
            mat === Mat.COPPER ||
            mat === Mat.GOLD ||
            MAT_ELECTRIC[mat] > 0
          ) {
            const heated = setTempC(cell, Math.min(MAX_TEMP_C, getTempC(cell) + 140 * effPower));
            this.chunks.setCell(wx, wy, setState(heated, 7));
          } else if (
            mat === Mat.OIL ||
            mat === Mat.SOFTWOOD ||
            mat === Mat.HARDWOOD ||
            mat === Mat.LEAVES ||
            mat === Mat.VINE ||
            mat === Mat.TENT_CLOTH
          ) {
            this.chunks.setCell(wx, wy, packCell(Mat.FIRE, 950, hashVariant(wx, wy), 0, 0, parity));
          } else if (mat !== Mat.BEDROCK) {
            this.chunks.setCell(
              wx,
              wy,
              setTempC(cell, Math.min(MAX_TEMP_C, getTempC(cell) + 240 * effPower))
            );
          }

          // Electrify/fuse/ignite adjacent neighbors along the bolt
          for (let k = 0; k < 4; k++) {
            const nx = wx + DX4[k];
            const ny = wy + DY4[k];
            if (!this.chunks.isInBounds(nx, ny)) continue;
            const nCell = this.chunks.getCell(nx, ny);
            const nMat = nCell & 0xff;
            if (nMat === Mat.AIR || nMat === Mat.SPARK) continue;

            if (nMat === Mat.NATURAL_GAS) {
              this.explodeAt(nx, ny, 12 + stage * 2, true, stage);
            } else if (nMat === Mat.SAND || nMat === Mat.WET_SAND) {
              if (!isBranch || this.randFloat() < 0.65) {
                this.chunks.setCell(nx, ny, packCell(Mat.MOLTEN_GLASS, 1720, hashVariant(nx, ny), 0, 0, parity));
              }
            } else if (
              nMat === Mat.WATER ||
              nMat === Mat.IRON ||
              nMat === Mat.COPPER ||
              nMat === Mat.GOLD ||
              MAT_ELECTRIC[nMat] > 0
            ) {
              const heated = setTempC(nCell, Math.min(MAX_TEMP_C, getTempC(nCell) + 90 * effPower));
              this.chunks.setCell(nx, ny, setState(heated, 7));
            } else if (
              nMat === Mat.OIL ||
              nMat === Mat.SOFTWOOD ||
              nMat === Mat.HARDWOOD ||
              nMat === Mat.LEAVES ||
              nMat === Mat.VINE
            ) {
              this.chunks.setCell(nx, ny, packCell(Mat.FIRE, 880, hashVariant(nx, ny), 0, 0, parity));
            }
          }
        }
      }
    };

    const mainDepth = dist > 60 ? 4 : 3;
    const mainJitter = Math.min(18, Math.max(3, dist * 0.14));
    const mainPts = buildMidpointPath(x0, y0, x1, y1, mainDepth, mainJitter);
    traceBoltPath(mainPts, false);

    // 1-2 short side branches off midpoint vertices
    const branchCount = 1 + (this.randU32() & 1);
    const mainAngle = Math.atan2(y1 - y0, x1 - x0);
    for (let b = 0; b < branchCount; b++) {
      const idx = Math.max(
        1,
        Math.min(mainPts.length - 2, Math.floor(mainPts.length * (0.32 + b * 0.28)))
      );
      const origin = mainPts[idx];
      const side = (b & 1) === 0 ? 1 : -1;
      const angle = mainAngle + side * (0.55 + this.randFloat() * 0.45);
      const bLen = Math.max(6, dist * (0.24 + this.randFloat() * 0.16));
      const bx = origin.x + Math.cos(angle) * bLen;
      const by = origin.y + Math.sin(angle) * bLen;
      const branchPts = buildMidpointPath(origin.x, origin.y, bx, by, 2, Math.max(2, bLen * 0.18));
      traceBoltPath(branchPts, true);
    }

    this.pushEvent('lightning', x1, y1, Math.min(1, 0.55 + effPower * 0.2 + stage * 0.08));
  }

  applyEarthPillar(
    x: number,
    y: number,
    width: number,
    height: number,
    power: number,
    stage: EvolutionStage
  ): void {
    const cx = Math.round(x);
    let baseY = Math.round(y);
    const w = Math.max(2, Math.round(width));
    const h = Math.max(4, Math.round(height));
    const parity = this.tick & 1;

    // Scan downward from (x, y) to locate solid ground (or keep y if underground/mid-air)
    if (this.chunks.isInBounds(cx, baseY)) {
      const startMat = this.chunks.getCell(cx, baseY) & 0xff;
      const startKind = MAT_STATE[startMat];
      if (startKind !== StateKind.SOLID && startKind !== StateKind.POWDER) {
        const maxScan = 64;
        for (let dy = 1; dy <= maxScan; dy++) {
          const sy = baseY + dy;
          if (!this.chunks.isInBounds(cx, sy)) break;
          const m = this.chunks.getCell(cx, sy) & 0xff;
          const k = MAT_STATE[m];
          if (k === StateKind.SOLID || k === StateKind.POWDER) {
            baseY = sy;
            break;
          }
        }
      }
    }

    // Raise tapered natural granite/sandstone monolith upward from baseY to baseY - h
    const maxHalfW = Math.max(1, Math.round(w * 0.5));
    for (let row = -1; row <= h; row++) {
      const wy = baseY - row;
      const t = Math.max(0, row / h);
      const halfW = Math.max(1, Math.round(maxHalfW * (1 - t * 0.42)));

      for (let dx = -halfW; dx <= halfW; dx++) {
        const wx = cx + dx;
        if (!this.chunks.isInBounds(wx, wy)) continue;

        const existingCell = this.chunks.getCell(wx, wy);
        const existingMat = existingCell & 0xff;
        if (existingMat === Mat.BEDROCK) continue;

        const existingKind = MAT_STATE[existingMat];
        // Allow anchoring 1-2 rows at base; above base displace AIR, liquids, gases, energy, and soft foliage
        const canReplace =
          row <= 0 ||
          existingMat === Mat.AIR ||
          existingKind === StateKind.LIQUID ||
          existingKind === StateKind.GAS ||
          existingKind === StateKind.ENERGY ||
          existingMat === Mat.SNOW ||
          existingMat === Mat.LEAVES ||
          existingMat === Mat.VINE ||
          existingMat === Mat.WILDFLOWER;

        if (!canReplace) continue;

        // Displace water/liquid cleanly outward so pillars splash through lakes
        if (existingKind === StateKind.LIQUID) {
          const pushDir = dx < 0 ? -1 : 1;
          const tx = wx + pushDir * (halfW - Math.abs(dx) + 2);
          const ty = wy - 1;
          if (this.chunks.isInBounds(tx, ty) && (this.chunks.getCell(tx, ty) & 0xff) === Mat.AIR) {
            this.chunks.setCell(tx, ty, setParity(setFlow(existingCell, 3), parity));
          }
        }

        const isEdgeOrStrata = Math.abs(dx) === halfW || ((wy + (hashVariant(wx, wy) & 3)) % 5 === 0);
        const rockMat = isEdgeOrStrata ? Mat.SANDSTONE : Mat.GRANITE;
        this.chunks.setCell(wx, wy, packCell(rockMat, 20, hashVariant(wx, wy), 0, 0, parity));
      }
    }

    // Scatter gravel debris chunks at the crest
    const crestY = baseY - h;
    const crestHalfW = Math.max(1, Math.round(maxHalfW * 0.6)) + 2;
    const debrisCount = Math.min(12, Math.max(4, Math.round(w * 0.8 + stage)));
    for (let i = 0; i < debrisCount; i++) {
      const dx = ((this.randU32() % (crestHalfW * 2 + 1)) | 0) - crestHalfW;
      const dy = 1 + (this.randU32() % 3);
      const wx = cx + dx;
      const wy = crestY - dy;
      if (this.chunks.isInBounds(wx, wy) && (this.chunks.getCell(wx, wy) & 0xff) === Mat.AIR) {
        this.chunks.setCell(wx, wy, packCell(Mat.GRAVEL, 20, hashVariant(wx, wy), 0, 3, parity));
      }
    }

    this.pushEvent('shatter', cx, baseY - (h >> 1), Math.min(1, 0.4 + power * 0.2 + stage * 0.06));
  }

  spawnSolarFlare(
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius: number,
    power: number,
    stage: EvolutionStage
  ): void {
    let slot = this.solarFlares[0];
    for (let i = 0; i < this.solarFlares.length; i++) {
      if (!this.solarFlares[i].active) {
        slot = this.solarFlares[i];
        break;
      }
      if (this.solarFlares[i].age > slot.age) {
        slot = this.solarFlares[i];
      }
    }

    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.radius = Math.max(3, radius);
    slot.power = Math.max(0.5, power);
    slot.stage = stage;
    slot.age = 0;
    slot.maxAge = Math.max(40, Math.min(160, Math.round(80 + slot.power * 20)));
  }

  private stepSolarFlares(): void {
    const parity = this.tick & 1;

    for (let i = 0; i < this.solarFlares.length; i++) {
      const flare = this.solarFlares[i];
      if (!flare.active) continue;

      flare.age++;
      const speed = Math.hypot(flare.vx, flare.vy);
      const ux = speed > 0.001 ? flare.vx / speed : 0;
      const uy = speed > 0.001 ? flare.vy / speed : 0;
      const noseR = Math.max(1, flare.radius * 0.45);
      const substeps = Math.max(1, Math.min(10, Math.ceil(speed)));
      const stepX = flare.vx / substeps;
      const stepY = flare.vy / substeps;
      let hit = false;

      for (let s = 0; s < substeps; s++) {
        flare.x += stepX;
        flare.y += stepY;
        const wx = Math.round(flare.x);
        const wy = Math.round(flare.y);
        if (!this.chunks.isInBounds(wx, wy)) {
          flare.active = false;
          break;
        }
        const centerMat = this.chunks.getCell(wx, wy) & 0xff;
        const noseX = Math.round(flare.x + ux * noseR);
        const noseY = Math.round(flare.y + uy * noseR);
        const noseMat = this.chunks.isInBounds(noseX, noseY)
          ? this.chunks.getCell(noseX, noseY) & 0xff
          : Mat.AIR;
        if (
          (MAT_STATE[centerMat] === StateKind.SOLID && MAT_HARDNESS[centerMat] >= 0.45) ||
          (MAT_STATE[noseMat] === StateKind.SOLID && MAT_HARDNESS[noseMat] >= 0.45)
        ) {
          hit = true;
          break;
        }
      }

      if (!flare.active) continue;

      // Radiate intense blackbody heat (+350..900°C) in a thermal halo
      const cx = Math.round(flare.x);
      const cy = Math.round(flare.y);
      const haloR = Math.max(5, Math.round(flare.radius * 2.0));
      const haloR2 = haloR * haloR;
      const coreR2 = flare.radius * flare.radius;
      const baseHeat = Math.min(900, Math.max(350, 350 + flare.power * 220 + flare.stage * 70));

      for (let dy = -haloR; dy <= haloR; dy++) {
        for (let dx = -haloR; dx <= haloR; dx++) {
          const d2 = dx * dx + dy * dy;
          if (d2 > haloR2) continue;
          const wx = cx + dx;
          const wy = cy + dy;
          if (!this.chunks.isInBounds(wx, wy)) continue;

          const cell = this.chunks.getCell(wx, wy);
          const mat = cell & 0xff;
          if (mat === Mat.AIR) {
            if (d2 <= coreR2 && this.randFloat() < 0.14) {
              this.chunks.setCell(wx, wy, packCell(Mat.FIRE, 1800, hashVariant(wx, wy), 2, 0, parity));
            }
            continue;
          }
          if (mat === Mat.BEDROCK) continue;

          const falloff = 1 - Math.sqrt(d2) / (haloR + 1);
          const heatDelta = baseHeat * (0.2 + 0.8 * falloff * falloff);
          const nextTemp = Math.min(MAX_TEMP_C, getTempC(cell) + heatDelta);
          if (nextTemp >= MAT_TEMP_HIGH[mat] && MAT_STATE_HIGH[mat] !== mat) {
            const nextMat = MAT_STATE_HIGH[mat];
            this.chunks.setCell(
              wx,
              wy,
              nextMat === Mat.AIR
                ? 0
                : packCell(nextMat, nextTemp, hashVariant(wx, wy), 0, 0, parity)
            );
          } else {
            this.chunks.setCell(wx, wy, setTempC(cell, nextTemp));
          }
        }
      }

      if (hit) {
        const blastR = Math.min(42, Math.max(10, flare.radius * 2.6 + flare.power * 3 + flare.stage * 2));
        this.explodeAt(cx, cy, blastR, true, flare.stage);
        flare.active = false;
      } else if (flare.age >= 360) {
        flare.active = false;
      }
    }
  }

  applyVoidRift(
    x: number,
    y: number,
    radius: number,
    power: number,
    stage: EvolutionStage
  ): void {
    const cx = Math.round(x);
    const cy = Math.round(y);
    const r = Math.max(2, Math.round(radius));
    const r2 = r * r;
    const innerR = Math.max(0.5, r - 1.25);
    const innerR2 = innerR * innerR;
    const outerR = r + 1.5;
    const outerR2 = outerR * outerR;
    const scanR = Math.ceil(outerR);
    const canEraseBedrock = power >= 65 || stage >= 4;
    const parity = this.tick & 1;

    for (let dy = -scanR; dy <= scanR; dy++) {
      for (let dx = -scanR; dx <= scanR; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > outerR2) continue;
        const wx = cx + dx;
        const wy = cy + dy;
        if (!this.chunks.isInBounds(wx, wy)) continue;

        const mat = this.chunks.getCell(wx, wy) & 0xff;
        if (d2 <= r2) {
          if (mat === Mat.AIR) continue;
          if (mat === Mat.BEDROCK && !canEraseBedrock) continue;
          if (d2 >= innerR2 && this.randFloat() < 0.35) {
            this.chunks.setCell(wx, wy, packCell(Mat.SPACE_DUST, -40, hashVariant(wx, wy), 0, 0, parity));
          } else {
            this.chunks.setCell(wx, wy, 0);
          }
        } else if (mat === Mat.AIR && this.randFloat() < 0.14) {
          this.chunks.setCell(wx, wy, packCell(Mat.SPACE_DUST, -40, hashVariant(wx, wy), 0, 0, parity));
        }
      }
    }
  }

  private displaceCircle(
    cx: number,
    cy: number,
    r: number,
    ux: number,
    uy: number,
    pushSteps: number
  ): void {
    const r2 = r * r;
    const parity = this.tick & 1;

    // Order scan along push direction (far side first) to minimize self-blocking
    const startX = ux >= 0 ? r : -r;
    const endX = ux >= 0 ? -r - 1 : r + 1;
    const stepX = ux >= 0 ? -1 : 1;
    const startY = uy >= 0 ? r : -r;
    const endY = uy >= 0 ? -r - 1 : r + 1;
    const stepY = uy >= 0 ? -1 : 1;

    for (let dy = startY; dy !== endY; dy += stepY) {
      for (let dx = startX; dx !== endX; dx += stepX) {
        if (dx * dx + dy * dy > r2) continue;
        const wx = cx + dx;
        const wy = cy + dy;
        if (!this.chunks.isInBounds(wx, wy)) continue;

        const cell = this.chunks.getCell(wx, wy);
        const mat = cell & 0xff;
        if (mat === Mat.AIR || MAT_STATE[mat] === StateKind.SOLID) continue;

        const tx = Math.round(wx + ux * pushSteps);
        const ty = Math.round(wy + uy * pushSteps);
        if (this.chunks.isInBounds(tx, ty) && isGasOrEmpty(this.chunks.getCell(tx, ty) & 0xff)) {
          const dst = this.chunks.getCell(tx, ty);
          this.chunks.setCell(tx, ty, setParity(setFlow(cell, 3), parity));
          this.chunks.setCell(wx, wy, dst);
        }
      }
    }
  }

  /**
   * Paints actively gripped telekinesis cells, flying TK/meteor projectiles,
   * and blazing Solar Flare cores onto the packed RGBA8 snapshot buffer.
   * Returns the window-local rectangle it painted, or null if it painted nothing.
   * The caller must upload that rectangle (and the previous frame's) or trails smear.
   */
  overlaySnapshot(
    out: Uint8Array,
    originX: number,
    originY: number,
    width: number,
    height: number
  ): { x: number; y: number; w: number; h: number } | null {
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    const mark = (lx: number, ly: number): void => {
      if (lx < minX) minX = lx;
      if (lx > maxX) maxX = lx;
      if (ly < minY) minY = ly;
      if (ly > maxY) maxY = ly;
    };

    if (this.tkCount > 0) {
      for (let i = 0; i < this.tkCount; i++) {
        const wx = Math.round(this.tkX + this.tkOx[i]);
        const wy = Math.round(this.tkY + this.tkOy[i]);
        const lx = wx - originX;
        const ly = wy - originY;
        if (lx < 0 || ly < 0 || lx >= width || ly >= height) continue;
        const o = (ly * width + lx) << 2;
        out[o] = this.tkMat[i];
        out[o + 1] = encodeTempByte(this.tkTemp[i]);
        out[o + 2] = ((i & 3) << 6) | 3;
        out[o + 3] = Math.max(out[o + 3], this.tkCompressed > 0.2 ? 255 : 210);
        mark(lx, ly);
      }
    }

    for (let p = 0; p < this.projectiles.length; p++) {
      const proj = this.projectiles[p];
      if (!proj.active) continue;
      for (let i = 0; i < proj.count; i++) {
        const wx = Math.round(proj.x + proj.ox[i]);
        const wy = Math.round(proj.y + proj.oy[i]);
        const lx = wx - originX;
        const ly = wy - originY;
        if (lx < 0 || ly < 0 || lx >= width || ly >= height) continue;
        const o = (ly * width + lx) << 2;
        out[o] = proj.isMeteor ? Mat.MAGMA : proj.mats[i];
        out[o + 1] = encodeTempByte(proj.isMeteor ? Math.max(proj.temps[i], 1800) : proj.temps[i]);
        out[o + 2] = ((i & 3) << 6) | 3;
        out[o + 3] = 255;
        mark(lx, ly);
      }
    }

    const solarTempByte = encodeTempByte(2800);
    for (let i = 0; i < this.solarFlares.length; i++) {
      const flare = this.solarFlares[i];
      if (!flare.active) continue;
      const cx = Math.round(flare.x);
      const cy = Math.round(flare.y);
      const r = Math.max(2, Math.round(flare.radius));
      const r2 = r * r;
      const innerR2 = r * r * 0.45;
      for (let dy = -r; dy <= r; dy++) {
        const ly = cy + dy - originY;
        if (ly < 0 || ly >= height) continue;
        for (let dx = -r; dx <= r; dx++) {
          const d2 = dx * dx + dy * dy;
          if (d2 > r2) continue;
          const lx = cx + dx - originX;
          if (lx < 0 || lx >= width) continue;
          const o = (ly * width + lx) << 2;
          out[o] = d2 <= innerR2 ? Mat.FIRE : Mat.MAGMA;
          out[o + 1] = solarTempByte;
          out[o + 2] = (((lx + ly) & 3) << 6) | 3;
          out[o + 3] = 255;
          mark(lx, ly);
        }
      }
    }

    if (maxX < 0) return null;
    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }
}

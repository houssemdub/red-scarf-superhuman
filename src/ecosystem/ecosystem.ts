import { CHUNK_SIZE } from '../sim/cell.ts';
import { Mat } from '../sim/materials.ts';
import { type WorldGridView, Y_CAVES_START, Y_DEEP_CORE, Y_SEA_LEVEL, Y_SPACE } from '../types.ts';
import { hash2D, hashInt, mulberry32 } from '../world/noise.ts';
import { getBiomeAt, getSurfaceY } from '../world/worldGen.ts';

export type WildlifeKind = 'bird' | 'grazer' | 'fish' | 'firefly' | 'sprite';
export type WildlifeState = 'calm' | 'curious' | 'flee' | 'perch';

export interface WildlifeEntity {
  id: number;
  kind: WildlifeKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  chunkKey: string;
  facing: 1 | -1;
  phase: number;
  state: WildlifeState;
  size: number;
  color: string;
  grazing: boolean;
  perched: boolean;
  visible: boolean;
}

export interface ShockwaveSource {
  x: number;
  y: number;
  radius: number;
}

export const MAX_CAPS: Readonly<Record<WildlifeKind, number>> = {
  bird: 2,
  grazer: 1,
  fish: 2,
  firefly: 2,
  sprite: 2,
};

const ALL_KINDS: readonly WildlifeKind[] = ['bird', 'grazer', 'fish', 'firefly', 'sprite'];

const BIRD_COLORS = ['#f5f7fa', '#ffd478', '#9be2ff', '#f28b7d'];
const GRAZER_COLORS = ['#e8d5b7', '#c9a980', '#ddd0bf', '#b89472'];
const FISH_COLORS = ['#ff9e42', '#6be6ff', '#ffe266', '#ff7da4'];
const FIREFLY_COLORS = ['#ffe866', '#d8ff6b', '#ffd24d'];
const SPRITE_COLORS = ['#4dffb8', '#78e8ff', '#c59cff'];

function makeChunkKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

function emptyCounts(): Record<WildlifeKind, number> {
  return { bird: 0, grazer: 0, fish: 0, firefly: 0, sprite: 0 };
}

function inGrid(grid: WorldGridView | null, wx: number, wy: number): boolean {
  if (!grid) return false;
  return (
    wx >= grid.originX &&
    wx < grid.originX + grid.width &&
    wy >= grid.originY &&
    wy < grid.originY + grid.height
  );
}

function isNightTime(timeOfDay: number): boolean {
  const t = ((timeOfDay % 1) + 1) % 1;
  return t < 0.24 || t > 0.74;
}

export class EcosystemManager {
  private entities: WildlifeEntity[] = [];
  private nextId = 1;
  private activeChunks = new Set<string>();
  private populatedChunks = new Set<string>();
  private chunkCounts = new Map<string, Record<WildlifeKind, number>>();
  private stateTimers = new Map<number, number>();
  private lastDensityMult = 1;

  clear(): void {
    this.entities.length = 0;
    this.activeChunks.clear();
    this.populatedChunks.clear();
    this.chunkCounts.clear();
    this.stateTimers.clear();
    this.nextId = 1;
  }

  getEntities(): readonly WildlifeEntity[] {
    return this.entities;
  }

  getChunkCounts(chunkKey: string): Record<string, number> {
    const c = this.chunkCounts.get(chunkKey);
    if (!c) return emptyCounts();
    return {
      bird: c.bird,
      grazer: c.grazer,
      fish: c.fish,
      firefly: c.firefly,
      sprite: c.sprite,
    };
  }

  private getOrCreateCounts(chunkKey: string): Record<WildlifeKind, number> {
    let c = this.chunkCounts.get(chunkKey);
    if (!c) {
      c = emptyCounts();
      this.chunkCounts.set(chunkKey, c);
    }
    return c;
  }

  private addEntity(entity: WildlifeEntity): boolean {
    const counts = this.getOrCreateCounts(entity.chunkKey);
    if (counts[entity.kind] >= MAX_CAPS[entity.kind]) {
      return false;
    }
    counts[entity.kind]++;
    this.entities.push(entity);
    return true;
  }

  private effectiveCap(kind: WildlifeKind, densityMult: number): number {
    if (densityMult <= 0) return 0;
    const scaled = Math.round(MAX_CAPS[kind] * densityMult);
    return Math.min(MAX_CAPS[kind], Math.max(0, scaled));
  }

  syncActiveChunks(
    seed: number,
    centerX: number,
    centerY: number,
    chunkRadius: number,
    grid: WorldGridView | null,
    densityMult = 1.0
  ): void {
    const clampedDensity = Math.max(0, densityMult);
    const radius = Math.max(0, Math.floor(chunkRadius));
    const centerCx = Math.floor(centerX / CHUNK_SIZE);
    const centerCy = Math.floor(centerY / CHUNK_SIZE);

    const nextActive = new Set<string>();
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        nextActive.add(makeChunkKey(centerCx + dx, centerCy + dy));
      }
    }

    // Remove stale populated chunk markers when chunks leave the active window
    for (const key of this.populatedChunks) {
      if (!nextActive.has(key)) {
        this.populatedChunks.delete(key);
      }
    }
    // If density increased significantly, allow active chunks to top up toward new cap
    if (clampedDensity > this.lastDensityMult + 0.05) {
      this.populatedChunks.clear();
    }
    this.lastDensityMult = clampedDensity;
    this.activeChunks = nextActive;

    // Filter existing entities: keep only active chunks & enforce strict caps
    const freshCounts = new Map<string, Record<WildlifeKind, number>>();
    const kept: WildlifeEntity[] = [];

    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      const cx = Math.floor(e.x / CHUNK_SIZE);
      const cy = Math.floor(e.y / CHUNK_SIZE);
      const key = makeChunkKey(cx, cy);
      if (!nextActive.has(key)) {
        this.stateTimers.delete(e.id);
        continue;
      }

      let counts = freshCounts.get(key);
      if (!counts) {
        counts = emptyCounts();
        freshCounts.set(key, counts);
      }
      const cap = this.effectiveCap(e.kind, clampedDensity);
      if (counts[e.kind] >= cap || counts[e.kind] >= MAX_CAPS[e.kind]) {
        this.stateTimers.delete(e.id);
        continue;
      }

      e.chunkKey = key;
      counts[e.kind]++;
      kept.push(e);
    }

    this.entities = kept;
    this.chunkCounts = freshCounts;

    if (clampedDensity <= 0) return;

    // Populate newly active chunks deterministically while obeying strict MAX_CAPS
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const cx = centerCx + dx;
        const cy = centerCy + dy;
        const key = makeChunkKey(cx, cy);
        if (this.populatedChunks.has(key)) continue;
        this.populatedChunks.add(key);
        this.populateChunk(seed, cx, cy, key, grid, clampedDensity);
      }
    }
  }

  private populateChunk(
    seed: number,
    cx: number,
    cy: number,
    chunkKey: string,
    grid: WorldGridView | null,
    densityMult: number
  ): void {
    const x0 = cx * CHUNK_SIZE;
    const y0 = cy * CHUNK_SIZE;
    const y1 = y0 + CHUNK_SIZE - 1;
    const midX = x0 + 64;
    const midY = y0 + 64;

    // No wildlife in outer space or deep molten core
    if (y1 < Y_SPACE || y0 >= Y_DEEP_CORE) return;

    const rand = mulberry32(hash2D(cx, cy, seed ^ 0xec0515));
    const biome = getBiomeAt(seed, midX, midY);
    const surfMid = getSurfaceY(seed, midX);
    const counts = this.getOrCreateCounts(chunkKey);

    const spawnBoost = Math.min(1.5, densityMult);

    // 1. Birds: sky, surface air, and coastal airspace (~35% of eligible sky chunks get 1-2 birds)
    if (
      (biome === 'meadow' ||
        biome === 'forest' ||
        biome === 'cherry' ||
        biome === 'bamboo_forest' ||
        biome === 'autumn_woods' ||
        biome === 'swamp' ||
        biome === 'redwood_highlands' ||
        biome === 'snowy_taiga' ||
        biome === 'aurora' ||
        biome === 'canyon_desert' ||
        biome === 'alpine_glacier' ||
        biome === 'troposphere' ||
        biome === 'ocean') &&
      y0 <= surfMid + 12
    ) {
      const cap = this.effectiveCap('bird', densityMult);
      const desired =
        cap > 0 && rand() < 0.35 * spawnBoost ? Math.min(cap, 1 + (rand() < 0.45 * spawnBoost ? 1 : 0)) : 0;
      for (let i = 0; i < desired && counts.bird < cap; i++) {
        const wx = x0 + 10 + rand() * (CHUNK_SIZE - 20);
        const sy = getSurfaceY(seed, Math.round(wx));
        const maxAirY = Math.min(y1 - 6, Math.min(sy, Y_SEA_LEVEL) - 10);
        if (maxAirY <= y0 + 6) continue;
        const wy = y0 + 6 + rand() * (maxAirY - (y0 + 6));
        const ix = Math.round(wx);
        const iy = Math.round(wy);
        if (inGrid(grid, ix, iy) && (grid!.isSolid(ix, iy) || grid!.isLiquid(ix, iy))) continue;

        const facing: 1 | -1 = rand() < 0.5 ? 1 : -1;
        this.addEntity({
          id: this.nextId++,
          kind: 'bird',
          x: wx,
          y: wy,
          vx: facing * (14 + rand() * 14),
          vy: (rand() - 0.5) * 4,
          chunkKey,
          facing,
          phase: rand() * Math.PI * 2,
          state: 'calm',
          size: 0.9 + rand() * 0.2,
          color: BIRD_COLORS[(rand() * BIRD_COLORS.length) | 0],
          grazing: false,
          perched: false,
          visible: true,
        });
      }
    }

    // 2. Grazers: peaceful land-surface wanderers (~25% of meadow/forest/grove chunks get 1 grazer)
    if (
      (biome === 'meadow' ||
        biome === 'forest' ||
        biome === 'cherry' ||
        biome === 'bamboo_forest' ||
        biome === 'autumn_woods' ||
        biome === 'redwood_highlands' ||
        biome === 'snowy_taiga' ||
        biome === 'canyon_desert' ||
        biome === 'alpine_glacier') &&
      surfMid >= y0 + 6 &&
      surfMid <= y1 - 4
    ) {
      const cap = this.effectiveCap('grazer', densityMult);
      const chance =
        biome === 'meadow' || biome === 'forest' || biome === 'cherry' || biome === 'autumn_woods' ? 0.25 : 0.16;
      const desired = cap > 0 && rand() < chance * spawnBoost ? 1 : 0;
      for (let i = 0; i < desired && counts.grazer < cap; i++) {
        const wx = x0 + 14 + rand() * (CHUNK_SIZE - 28);
        const ix = Math.round(wx);
        let sy = getSurfaceY(seed, ix);
        if (sy < y0 + 6 || sy > y1 - 4) continue;

        // Refine exact ground height if inside loaded snapshot
        if (inGrid(grid, ix, sy)) {
          while (sy > y0 + 4 && grid!.isSolid(ix, sy - 1)) sy--;
          while (sy < y1 - 2 && !grid!.isSolid(ix, sy)) sy++;
          if (grid!.isLiquid(ix, sy - 1) || grid!.getMat(ix, sy) === Mat.MAGMA) continue;
        } else if (sy >= Y_SEA_LEVEL - 2) {
          continue;
        }

        const facing: 1 | -1 = rand() < 0.5 ? 1 : -1;
        this.addEntity({
          id: this.nextId++,
          kind: 'grazer',
          x: wx,
          y: sy - 1,
          vx: facing * (5 + rand() * 3),
          vy: 0,
          chunkKey,
          facing,
          phase: rand() * Math.PI * 2,
          state: 'calm',
          size: 0.9 + rand() * 0.2,
          color: GRAZER_COLORS[(rand() * GRAZER_COLORS.length) | 0],
          grazing: false,
          perched: false,
          visible: true,
        });
      }
    }

    // 3. Fish: inside Mat.WATER bodies (~35% of water chunks get 1-2 fish)
    const capFish = this.effectiveCap('fish', densityMult);
    if (capFish > 0 && y1 >= Y_SEA_LEVEL - 10 && rand() < 0.35 * spawnBoost) {
      const desiredFish = Math.min(capFish, 1 + (rand() < 0.45 * spawnBoost ? 1 : 0));
      const attempts = biome === 'ocean' ? 14 : 10;
      for (let a = 0; a < attempts && counts.fish < desiredFish; a++) {
        const wx = x0 + 8 + rand() * (CHUNK_SIZE - 16);
        const wy = y0 + 8 + rand() * (CHUNK_SIZE - 16);
        const ix = Math.round(wx);
        const iy = Math.round(wy);

        let isWater = false;
        if (inGrid(grid, ix, iy)) {
          isWater = grid!.getMat(ix, iy) === Mat.WATER;
        } else if (biome === 'ocean') {
          const sy = getSurfaceY(seed, ix);
          isWater = iy >= Y_SEA_LEVEL + 4 && iy <= sy - 4;
        }
        if (!isWater) continue;

        const facing: 1 | -1 = rand() < 0.5 ? 1 : -1;
        this.addEntity({
          id: this.nextId++,
          kind: 'fish',
          x: wx,
          y: wy,
          vx: facing * (9 + rand() * 6),
          vy: 0,
          chunkKey,
          facing,
          phase: rand() * Math.PI * 2,
          state: 'calm',
          size: 0.9 + rand() * 0.2,
          color: FISH_COLORS[(rand() * FISH_COLORS.length) | 0],
          grazing: false,
          perched: false,
          visible: true,
        });
      }
    }

    // 4. Fireflies: glowing evening insects (~30% of meadow/forest chunks get 1-2 fireflies)
    if (
      (biome === 'meadow' ||
        biome === 'forest' ||
        biome === 'cherry' ||
        biome === 'bamboo_forest' ||
        biome === 'autumn_woods' ||
        biome === 'swamp' ||
        biome === 'redwood_highlands' ||
        biome === 'snowy_taiga' ||
        biome === 'aurora') &&
      surfMid >= y0 - 16 && surfMid <= y1 + 36) {
      const cap = this.effectiveCap('firefly', densityMult);
      const desired =
        cap > 0 && rand() < 0.65 * spawnBoost ? Math.min(cap, 1 + (rand() < 0.45 * spawnBoost ? 1 : 0)) : 0;
      for (let i = 0; i < desired && counts.firefly < cap; i++) {
        const wx = x0 + 10 + rand() * (CHUNK_SIZE - 20);
        const sy = getSurfaceY(seed, Math.round(wx));
        const wy = sy - (4 + rand() * 26);
        if (wy < y0 + 4 || wy > y1 - 4) continue;
        const ix = Math.round(wx);
        const iy = Math.round(wy);
        if (inGrid(grid, ix, iy) && (grid!.isSolid(ix, iy) || grid!.isLiquid(ix, iy))) continue;

        this.addEntity({
          id: this.nextId++,
          kind: 'firefly',
          x: wx,
          y: wy,
          vx: (rand() - 0.5) * 6,
          vy: (rand() - 0.5) * 4,
          chunkKey,
          facing: rand() < 0.5 ? 1 : -1,
          phase: rand() * Math.PI * 2,
          state: 'calm',
          size: 0.9 + rand() * 0.2,
          color: FIREFLY_COLORS[(rand() * FIREFLY_COLORS.length) | 0],
          grazing: false,
          perched: false,
          visible: true,
        });
      }
    }

    // 5. Sprites: luminous spirits (~35% of grotto/cathedral chunks get 1-2 sprites)
    if (y1 >= Y_CAVES_START && (biome === 'moss_grotto' || biome === 'crystal_cathedral' || biome === 'caverns')) {
      const cap = this.effectiveCap('sprite', densityMult);
      const chance = biome === 'moss_grotto' || biome === 'crystal_cathedral' ? 0.35 : 0.14;
      if (cap > 0 && rand() < chance * spawnBoost) {
        const desiredSprites = Math.min(cap, 1 + (rand() < 0.45 * spawnBoost ? 1 : 0));
        const attempts = 16;
        for (let a = 0; a < attempts && counts.sprite < desiredSprites; a++) {
          const wx = x0 + 10 + rand() * (CHUNK_SIZE - 20);
          const wy = y0 + 10 + rand() * (CHUNK_SIZE - 20);
          const ix = Math.round(wx);
          const iy = Math.round(wy);
          if (inGrid(grid, ix, iy)) {
            if (grid!.getMat(ix, iy) !== Mat.AIR) continue;
          } else if (biome === 'caverns') {
            continue;
          }

          this.addEntity({
            id: this.nextId++,
            kind: 'sprite',
            x: wx,
            y: wy,
            vx: (rand() - 0.5) * 8,
            vy: (rand() - 0.5) * 8,
            chunkKey,
            facing: rand() < 0.5 ? 1 : -1,
            phase: rand() * Math.PI * 2,
            state: 'calm',
            size: 0.9 + rand() * 0.2,
            color: SPRITE_COLORS[(rand() * SPRITE_COLORS.length) | 0],
            grazing: false,
            perched: false,
            visible: true,
          });
        }
      }
    }
  }

  private findThreatShockwave(
    x: number,
    y: number,
    shockwaves: readonly ShockwaveSource[],
    margin: number
  ): ShockwaveSource | null {
    for (let i = 0; i < shockwaves.length; i++) {
      const s = shockwaves[i];
      const dx = x - s.x;
      const dy = y - s.y;
      const r = s.radius + margin;
      if (dx * dx + dy * dy <= r * r) return s;
    }
    return null;
  }

  update(
    dt: number,
    playerX: number,
    playerY: number,
    playerSpeed: number,
    playerPower: number,
    timeOfDay: number,
    grid: WorldGridView | null,
    shockwaves: readonly ShockwaveSource[] = [],
    playerMeditating = false
  ): void {
    const step = dt < 0 ? 0 : dt > 0.1 ? 0.1 : dt;
    if (step === 0) return;

    const night = isNightTime(timeOfDay);

    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      e.phase += step * (e.kind === 'bird' ? 7.5 : e.kind === 'fish' ? 6.0 : 3.2);

      const dxP = playerX - e.x;
      const dyP = playerY - e.y;
      const distP = Math.hypot(dxP, dyP);
      const shock = this.findThreatShockwave(e.x, e.y, shockwaves, 45);

      let nx = e.x;
      let ny = e.y;

      switch (e.kind) {
        case 'bird': {
          e.visible = true;
          e.grazing = false;
          const supersonic = playerSpeed > 170 && distP < 170;
          const startled =
            shock !== null || supersonic || (!playerMeditating && distP < 36 && playerSpeed > 55);

          if (startled) {
            e.state = 'flee';
            e.perched = false;
            this.stateTimers.delete(e.id);
            const tx = shock ? e.x - shock.x : e.x - playerX;
            const ty = shock ? e.y - shock.y : e.y - playerY;
            const len = Math.hypot(tx, ty) || 1;
            const targetVx = (tx / len) * 72;
            const targetVy = Math.min(-24, (ty / len) * 52 - 18);
            e.vx += (targetVx - e.vx) * Math.min(1, step * 6);
            e.vy += (targetVy - e.vy) * Math.min(1, step * 6);
          } else if (playerMeditating && distP < 135) {
            // Peaceful curiosity: circle gently near meditating hero
            e.state = 'curious';
            e.perched = false;
            const orbitX = playerX + Math.cos(e.phase * 0.25 + e.id) * 28;
            const orbitY = playerY - 18 + Math.sin(e.phase * 0.35 + e.id) * 8;
            const tx = orbitX - e.x;
            const ty = orbitY - e.y;
            const len = Math.hypot(tx, ty) || 1;
            e.vx += ((tx / len) * 16 - e.vx) * Math.min(1, step * 3);
            e.vy += ((ty / len) * 12 - e.vy) * Math.min(1, step * 3);
          } else if (e.state === 'flee') {
            e.perched = false;
            if (distP > 130) {
              e.state = 'calm';
            } else {
              e.vy = Math.min(e.vy, -8);
            }
          } else if (e.perched || e.state === 'perch') {
            e.state = 'perch';
            e.perched = true;
            e.vx = 0;
            e.vy = 0;
            const timer = (this.stateTimers.get(e.id) ?? 3.5) - step;
            this.stateTimers.set(e.id, timer);
            const ix = Math.round(e.x);
            const iy = Math.round(e.y);
            const lostPerch = inGrid(grid, ix, iy + 2) && !grid!.isSolid(ix, iy + 2);
            if (timer <= 0 || lostPerch || (!playerMeditating && distP < 42)) {
              e.state = 'calm';
              e.perched = false;
              this.stateTimers.delete(e.id);
              e.vy = -16;
              e.vx = e.facing * 18;
            }
          } else {
            e.state = 'calm';
            e.perched = false;
            // Alternate between flapping climbs and thermal glides
            const thermalGlide = Math.sin(e.phase * 0.14 + e.id) > 0;
            const cruise = thermalGlide ? 16 : 21;
            e.vx += (e.facing * cruise - e.vx) * Math.min(1, step * 2.5);
            e.vy = thermalGlide
              ? 1.5 + Math.sin(e.phase * 0.35) * 2.5
              : -3.5 + Math.sin(e.phase * 0.85) * 5.5;

            // Perch near Mat.LEAVES canopy tops (or occasional solid perches)
            const ix = Math.round(e.x);
            const iy = Math.round(e.y);
            if (inGrid(grid, ix, iy + 2) && !grid!.isSolid(ix, iy)) {
              const belowMat = grid!.getMat(ix, iy + 2);
              const nearLeaves = belowMat === Mat.LEAVES || grid!.getMat(ix, iy + 1) === Mat.LEAVES;
              const canPerch =
                (nearLeaves && Math.sin(e.phase * 0.23) < -0.55) ||
                (grid!.isSolid(ix, iy + 2) && Math.sin(e.phase * 0.19) < -0.94);
              if (canPerch) {
                e.state = 'perch';
                e.perched = true;
                e.vx = 0;
                e.vy = 0;
                const dur = 3.0 + ((hashInt(e.id + Math.floor(e.phase), 0xbe1c4) & 1023) / 1024) * 3.5;
                this.stateTimers.set(e.id, dur);
              }
            }
          }

          nx = e.x + e.vx * step;
          ny = e.y + e.vy * step;

          // Avoid flying into solid rock or water
          const inx = Math.round(nx);
          const iny = Math.round(ny);
          if (inGrid(grid, inx, iny) && (grid!.isSolid(inx, iny) || grid!.isLiquid(inx, iny))) {
            ny = e.y - Math.max(2, Math.abs(e.vy * step) + 1.5);
            e.vy = -18;
            e.facing = e.facing === 1 ? -1 : 1;
            e.vx = e.facing * Math.max(12, Math.abs(e.vx));
          }
          if (Math.abs(e.vx) > 1) e.facing = e.vx >= 0 ? 1 : -1;
          break;
        }

        case 'grazer': {
          e.visible = true;
          e.perched = false;
          const groundShake = shock !== null;
          const threatNear =
            groundShake || (!playerMeditating && distP < 95 && (playerPower > 15 || playerSpeed > 120));

          if (threatNear) {
            e.state = 'flee';
            e.grazing = false;
            const awayX = shock ? e.x - shock.x : e.x - playerX;
            const dir: 1 | -1 = awayX >= 0 ? 1 : -1;
            e.facing = dir;
            e.vx += (dir * 30 - e.vx) * Math.min(1, step * 5.5);
          } else if (
            (playerMeditating && distP < 135) ||
            (distP < 95 && playerPower <= 15 && playerSpeed < 90)
          ) {
            // Lift head curiously toward calm / meditating hero
            e.state = 'curious';
            e.grazing = false;
            const dir: 1 | -1 = dxP >= 0 ? 1 : -1;
            e.facing = dir;
            const desiredVx = distP > 22 ? dir * 9.5 : 0;
            e.vx += (desiredVx - e.vx) * Math.min(1, step * 4);
          } else {
            e.state = 'calm';
            let timer = (this.stateTimers.get(e.id) ?? 0) - step;
            if (timer <= 0) {
              e.grazing = !e.grazing;
              const h = hashInt(e.id * 31 + Math.floor(e.phase * 10), e.grazing ? 0x61a2e : 0x7a1c);
              if (e.grazing) {
                // Stop to graze for 2-5 seconds with head lowered
                timer = 2.0 + ((h & 1023) / 1024) * 3.0;
              } else {
                // Walk peacefully for 2.5-6 seconds
                timer = 2.5 + ((h & 1023) / 1024) * 3.5;
                if (((h >>> 10) & 3) === 0) {
                  e.facing = e.facing === 1 ? -1 : 1;
                }
              }
            }
            this.stateTimers.set(e.id, timer);

            if (e.grazing) {
              e.vx *= Math.max(0, 1 - step * 8);
            } else {
              e.vx += (e.facing * 7.5 - e.vx) * Math.min(1, step * 3);
            }
          }

          nx = e.x + e.vx * step;
          ny = e.y;

          const ix = Math.round(nx);
          const iy = Math.round(ny);
          if (inGrid(grid, ix, iy)) {
            // Step up gentle 1..2 cell slopes or turn around at steep walls / water
            if (grid!.isSolid(ix, iy)) {
              if (!grid!.isSolid(ix, iy - 1)) {
                ny = iy - 1;
              } else if (!grid!.isSolid(ix, iy - 2)) {
                ny = iy - 2;
              } else {
                nx = e.x;
                e.facing = e.facing === 1 ? -1 : 1;
                e.vx = e.facing * 6;
              }
            } else if (grid!.isLiquid(ix, iy) || grid!.isLiquid(ix, iy + 1)) {
              nx = e.x;
              e.facing = e.facing === 1 ? -1 : 1;
              e.vx = e.facing * 6;
            } else {
              // Gentle gravity settling onto ground
              let drop = 0;
              while (drop < 4 && inGrid(grid, ix, Math.round(ny) + 1) && !grid!.isSolid(ix, Math.round(ny) + 1)) {
                ny += 1;
                drop++;
              }
            }
          }
          break;
        }

        case 'fish': {
          e.visible = true;
          e.grazing = false;
          e.perched = false;
          const ixCur = Math.round(e.x);
          const iyCur = Math.round(e.y);
          const hotWater = inGrid(grid, ixCur, iyCur) && grid!.getTempC(ixCur, iyCur) > 45;
          const splashThreat = !playerMeditating && distP < 60 && playerSpeed > 80;

          if (shock !== null || hotWater || splashThreat) {
            e.state = 'flee';
            const awayX = shock ? e.x - shock.x : e.x - playerX;
            const awayY = shock ? e.y - shock.y : e.y - playerY;
            const len = Math.hypot(awayX, awayY) || 1;
            e.vx = (awayX / len) * 42;
            e.vy = (awayY / len) * 28;
          } else if (playerMeditating && distP < 95) {
            e.state = 'curious';
            const len = distP || 1;
            const desiredVx = distP > 14 ? (dxP / len) * 11 : e.facing * 6;
            const desiredVy = distP > 14 ? (dyP / len) * 6 : Math.sin(e.phase * 0.7) * 3;
            e.vx += (desiredVx - e.vx) * Math.min(1, step * 3);
            e.vy += (desiredVy - e.vy) * Math.min(1, step * 3);
          } else {
            e.state = 'calm';
            // Smooth darting bursts + gentle idle swim
            const dartBurst = Math.sin(e.phase * 0.28 + e.id) > 0.72;
            const cruise = dartBurst ? 20 : 8;
            e.vx += (e.facing * cruise - e.vx) * Math.min(1, step * (dartBurst ? 6 : 2.5));
            e.vy = Math.sin(e.phase * 0.8) * (dartBurst ? 4.5 : 2.5);
          }

          const candX = e.x + e.vx * step;
          const candY = e.y + e.vy * step;
          const icx = Math.round(candX);
          const icy = Math.round(candY);

          if (!inGrid(grid, icx, icy) || grid!.getMat(icx, icy) === Mat.WATER) {
            nx = candX;
            ny = candY;
          } else {
            // Try horizontal or vertical component alone to stay strictly inside Mat.WATER
            if (inGrid(grid, icx, iyCur) && grid!.getMat(icx, iyCur) === Mat.WATER) {
              nx = candX;
              ny = e.y;
              e.vy = -e.vy;
            } else if (inGrid(grid, ixCur, icy) && grid!.getMat(ixCur, icy) === Mat.WATER) {
              nx = e.x;
              ny = candY;
              e.facing = e.facing === 1 ? -1 : 1;
              e.vx = e.facing * Math.max(8, Math.abs(e.vx) * 0.7);
            } else {
              // Reverse inside pocket
              e.facing = e.facing === 1 ? -1 : 1;
              e.vx = e.facing * 9;
              e.vy = -e.vy * 0.5;
            }
          }
          if (Math.abs(e.vx) > 0.5) e.facing = e.vx >= 0 ? 1 : -1;
          break;
        }

        case 'firefly': {
          e.visible = night;
          e.grazing = false;
          if (shock !== null) {
            e.state = 'flee';
            e.perched = false;
            const tx = e.x - shock.x;
            const ty = e.y - shock.y;
            const len = Math.hypot(tx, ty) || 1;
            e.vx = (tx / len) * 32;
            e.vy = (ty / len) * 32;
          } else if (!night) {
            // Strictly hidden and resting during daytime (0.24..0.74)
            e.state = 'perch';
            e.perched = true;
            e.vx = Math.cos(e.phase * 0.4) * 1.5;
            e.vy = Math.sin(e.phase * 0.35) * 1.0;
          } else if (
            (playerMeditating && distP < 125) ||
            (distP < 75 && playerPower <= 15 && playerSpeed < 80)
          ) {
            e.state = 'curious';
            e.perched = false;
            const targetX = playerX + Math.cos(e.phase * 0.55 + e.id) * 16;
            const targetY = playerY - 8 + Math.sin(e.phase * 1.1 + e.id) * 7;
            const tx = targetX - e.x;
            const ty = targetY - e.y;
            const len = Math.hypot(tx, ty) || 1;
            e.vx += ((tx / len) * 9 - e.vx) * Math.min(1, step * 2.5);
            e.vy += ((ty / len) * 9 - e.vy) * Math.min(1, step * 2.5);
          } else {
            e.state = 'calm';
            e.perched = false;
            // Gentle lazy figure-8 drift (1:2 Lissajous ratio)
            e.vx = Math.cos(e.phase * 0.55) * 6.5;
            e.vy = Math.sin(e.phase * 1.1) * 3.8;
          }

          nx = e.x + e.vx * step;
          ny = e.y + e.vy * step;
          const ix = Math.round(nx);
          const iy = Math.round(ny);
          if (inGrid(grid, ix, iy) && (grid!.isSolid(ix, iy) || grid!.isLiquid(ix, iy))) {
            nx = e.x;
            ny = e.y - 1;
            e.vx = -e.vx;
            e.vy = -Math.abs(e.vy) - 2;
          }
          if (Math.abs(e.vx) > 0.5) e.facing = e.vx >= 0 ? 1 : -1;
          break;
        }

        case 'sprite': {
          e.visible = true;
          e.grazing = false;
          e.perched = false;
          const ixCur = Math.round(e.x);
          const iyCur = Math.round(e.y);
          const hot = inGrid(grid, ixCur, iyCur) && grid!.getTempC(ixCur, iyCur) > 65;

          if (shock !== null || hot) {
            e.state = 'flee';
            const tx = shock ? e.x - shock.x : e.x - playerX;
            const ty = shock ? e.y - shock.y : e.y - playerY;
            const len = Math.hypot(tx, ty) || 1;
            e.vx = (tx / len) * 36;
            e.vy = (ty / len) * 36;
          } else if (
            (playerMeditating && distP < 130) ||
            (distP > 16 && distP < 90 && playerPower <= 20 && playerSpeed < 90)
          ) {
            e.state = 'curious';
            const targetX = playerMeditating ? playerX + Math.cos(e.phase * 0.5 + e.id) * 18 : playerX;
            const targetY = playerMeditating ? playerY - 10 + Math.sin(e.phase * 0.7 + e.id) * 9 : playerY;
            const tx = targetX - e.x;
            const ty = targetY - e.y;
            const len = Math.hypot(tx, ty) || 1;
            e.vx += ((tx / len) * 12 - e.vx) * Math.min(1, step * 2.5);
            e.vy += ((ty / len) * 12 - e.vy) * Math.min(1, step * 2.5);
          } else {
            e.state = 'calm';
            e.vx = Math.cos(e.phase * 0.7) * 9;
            e.vy = Math.sin(e.phase * 1.1) * 7;
          }

          nx = e.x + e.vx * step;
          ny = e.y + e.vy * step;
          const ix = Math.round(nx);
          const iy = Math.round(ny);
          if (inGrid(grid, ix, iy) && grid!.getMat(ix, iy) !== Mat.AIR) {
            nx = e.x;
            ny = e.y;
            e.vx = -e.vx;
            e.vy = -e.vy;
          }
          if (Math.abs(e.vx) > 0.5) e.facing = e.vx >= 0 ? 1 : -1;
          break;
        }
      }

      this.commitMoveWithStrictCap(e, nx, ny);
    }
  }

  private commitMoveWithStrictCap(e: WildlifeEntity, nx: number, ny: number): void {
    const newCx = Math.floor(nx / CHUNK_SIZE);
    const newCy = Math.floor(ny / CHUNK_SIZE);
    const newKey = makeChunkKey(newCx, newCy);

    if (newKey === e.chunkKey) {
      e.x = nx;
      e.y = ny;
      return;
    }

    const oldCounts = this.chunkCounts.get(e.chunkKey);
    const destCounts = this.getOrCreateCounts(newKey);
    const canEnter =
      (this.activeChunks.size === 0 || this.activeChunks.has(newKey)) &&
      destCounts[e.kind] < MAX_CAPS[e.kind];

    if (canEnter) {
      if (oldCounts && oldCounts[e.kind] > 0) {
        oldCounts[e.kind]--;
      }
      destCounts[e.kind]++;
      e.chunkKey = newKey;
      e.x = nx;
      e.y = ny;
      return;
    }

    // Clamp cleanly inside current chunk so per-chunk MAX_CAPS is never exceeded
    const [curCxStr, curCyStr] = e.chunkKey.split(',');
    const curCx = Number(curCxStr);
    const curCy = Number(curCyStr);
    const minX = curCx * CHUNK_SIZE + 1;
    const maxX = (curCx + 1) * CHUNK_SIZE - 1;
    const minY = curCy * CHUNK_SIZE + 1;
    const maxY = (curCy + 1) * CHUNK_SIZE - 1;

    if (nx < minX || nx > maxX) {
      e.vx = -e.vx;
      e.facing = e.vx >= 0 ? 1 : -1;
    }
    if (ny < minY || ny > maxY) {
      e.vy = -e.vy;
    }
    e.x = nx < minX ? minX : nx > maxX ? maxX : nx;
    e.y = ny < minY ? minY : ny > maxY ? maxY : ny;
  }

  /** Verify every tracked chunk stays within strict per-chunk MAX_CAPS. */
  validateCaps(): boolean {
    for (const [, counts] of this.chunkCounts) {
      for (const kind of ALL_KINDS) {
        if (counts[kind] > MAX_CAPS[kind]) return false;
      }
    }
    return true;
  }
}

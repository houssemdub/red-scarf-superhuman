/// <reference lib="webworker" />

import { CHUNK_SHIFT, hashVariant, packCell } from './cell.ts';
import { ChunkManager, getSpiralChunkOrder, type SnapshotRect } from './chunkManager.ts';
import { PhysicsEngine } from './physicsStep.ts';
import { stampStructureAt } from '../world/worldGen.ts';
import type {
  SimEvent,
  WorkerCommand,
  WorkerFrameMessage,
  WorkerLoadProgressMessage,
} from '../types.ts';

const ctx = self as unknown as DedicatedWorkerGlobalScope;

let chunks = new ChunkManager(1337, 2);
let physics = new PhysicsEngine(chunks, true);

// Ping-pong pool of returned Transferable ArrayBuffers (never SharedArrayBuffer)
const recycledBuffers: ArrayBuffer[] = [];

// Progressive spiral preload state
let preloadSessionId = 0;
let preloadActive = false;
let preloadTimer: ReturnType<typeof setTimeout> | null = null;
let preloadQueue: Array<{ cx: number; cy: number }> = [];
let preloadIndex = 0;
let preloadCenterCx = 0;
let preloadCenterCy = 0;
let preloadRadius: 1 | 2 | 3 | 4 | 5 = 5;
let lastPreloadX = 0;
let lastPreloadY = 0;
let lastTimeOfDay = 0.5;
let worldBorderChunks = 0;
let lastStepX = 0;
let lastStepY = 0;

function acquireBuffer(byteLength: number): ArrayBuffer {
  // Reuse any returned buffer large enough; the receiver only reads the rect it was told about.
  for (let i = recycledBuffers.length - 1; i >= 0; i--) {
    if (recycledBuffers[i].byteLength >= byteLength) {
      const buf = recycledBuffers[i];
      recycledBuffers.splice(i, 1);
      return buf;
    }
  }
  return new ArrayBuffer(byteLength);
}

// Rectangle painted by snapshot overlays (projectiles, TK, solar flares) last frame.
// Its pixels must be re-uploaded this frame to erase the previous position.
let lastOverlayRect: { x: number; y: number; w: number; h: number } | null = null;

// Persistent full-window RGBA8 snapshot. Only the changed rectangle is packed each
// frame, so this buffer (not a recycled one) is the source of truth.
let frameBuf = new Uint8Array(0);
let frameW = 0;
let frameH = 0;

function ensureFrameBuffer(width: number, height: number): void {
  if (frameW !== width || frameH !== height || frameBuf.length !== width * height * 4) {
    frameBuf = new Uint8Array(width * height * 4);
    frameW = width;
    frameH = height;
  }
}

function unionRect(a: SnapshotRect | null, b: SnapshotRect | null): SnapshotRect | null {
  const aValid = a !== null && a.w > 0 && a.h > 0;
  const bValid = b !== null && b.w > 0 && b.h > 0;
  if (!aValid) return bValid ? b : null;
  if (!bValid) return a;
  const x0 = Math.min(a!.x, b!.x);
  const y0 = Math.min(a!.y, b!.y);
  const x1 = Math.max(a!.x + a!.w, b!.x + b!.w);
  const y1 = Math.max(a!.y + a!.h, b!.y + b!.h);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function emitFrameSnapshot(timeOfDay: number, events: SimEvent[]): void {
  const { originX, originY, width, height } = chunks.getOrigin();
  ensureFrameBuffer(width, height);

  // Bounds of the overlay cells about to be painted. The pack rectangle must cover both
  // the new overlay and the previous one so stale projectile pixels are erased.
  const overlayBounds = physics.overlaySnapshot(frameBuf, originX, originY, width, height, false);
  const packRect = unionRect(overlayBounds, lastOverlayRect);
  chunks.packSnapshot(frameBuf, timeOfDay, packRect ?? undefined);
  const overlayRect = physics.overlaySnapshot(frameBuf, originX, originY, width, height, true);
  lastOverlayRect = overlayRect;

  const dirty = chunks.getDirtyRect();
  const hasRect = dirty.w > 0 && dirty.h > 0;

  let buffer: ArrayBuffer | null = null;
  let dirtyW = 0;
  let dirtyH = 0;
  if (hasRect) {
    dirtyW = dirty.w;
    dirtyH = dirty.h;
    const needed = dirtyW * dirtyH * 4;
    buffer = acquireBuffer(needed);
    const dst = new Uint8Array(buffer);
    // Copy the rect out row by row so the transfer is tight (no full-window payload).
    for (let row = 0; row < dirtyH; row++) {
      const srcStart = ((dirty.y + row) * width + dirty.x) << 2;
      dst.set(frameBuf.subarray(srcStart, srcStart + (dirtyW << 2)), row * dirtyW * 4);
    }
  }

  const frame: WorkerFrameMessage = {
    type: 'frame',
    buffer,
    originX,
    originY,
    width,
    height,
    dirtyX: hasRect ? dirty.x : 0,
    dirtyY: hasRect ? dirty.y : 0,
    dirtyW,
    dirtyH,
    tick: physics.tick,
    activeChunks: chunks.getActiveChunkCount(),
    tkCount: physics.tkCount,
    tkX: physics.tkX,
    tkY: physics.tkY,
    tkCompressed: physics.tkCompressed,
    events,
  };
  if (buffer) ctx.postMessage(frame, [buffer]);
  else ctx.postMessage(frame);
}

function processPreloadTurn(sessionId: number): void {
  if (sessionId !== preloadSessionId || !preloadActive) {
    return;
  }

  const total = preloadQueue.length;
  let processedThisTurn = 0;
  const turnStart = performance.now();
  const turnTiles: Array<{ cx: number; cy: number; color: string }> = [];

  while (preloadIndex < total && (processedThisTurn === 0 || performance.now() - turnStart < 16)) {
    const coord = preloadQueue[preloadIndex];
    const res = chunks.prewarmChunk(coord.cx, coord.cy);
    preloadIndex++;
    processedThisTurn++;
    turnTiles.push({ cx: coord.cx, cy: coord.cy, color: res.color });
  }

  const done = preloadIndex >= total;
  if (done) {
    preloadActive = false;
    preloadTimer = null;
    // Post the completed RGBA8 snapshot before done:true so main thread
    // immediately has real terrain cells (e.g. for findSurfaceY) on done.
    emitFrameSnapshot(lastTimeOfDay, []);
  } else if (preloadIndex >= 9 && preloadIndex - processedThisTurn < 9) {
    // Progressive upload: render inner 3x3 terrain behind the loading screen early
    emitFrameSnapshot(lastTimeOfDay, []);
  }

  const progress: WorkerLoadProgressMessage = {
    type: 'load_progress',
    centerCx: preloadCenterCx,
    centerCy: preloadCenterCy,
    radius: preloadRadius,
    loaded: preloadIndex,
    total,
    tile: turnTiles[turnTiles.length - 1],
    tiles: turnTiles,
    done,
  };
  ctx.postMessage(progress);

  if (done) {
    return;
  }

  preloadTimer = setTimeout(() => {
    preloadTimer = null;
    processPreloadTurn(sessionId);
  }, 0);
}

function startPreload(centerX: number, centerY: number, radiusOverride?: 1 | 2 | 3 | 4 | 5): void {
  if (preloadTimer !== null) {
    clearTimeout(preloadTimer);
    preloadTimer = null;
  }
  preloadSessionId++;
  const sessionId = preloadSessionId;
  lastPreloadX = centerX;
  lastPreloadY = centerY;

  const win = chunks.beginCenterWindow(centerX, centerY);
  const targetRadius: 1 | 2 | 3 | 4 | 5 = radiusOverride ?? chunks.getRadius();
  preloadQueue = getSpiralChunkOrder(win.centerCx, win.centerCy, targetRadius);
  preloadIndex = 0;
  preloadCenterCx = win.centerCx;
  preloadCenterCy = win.centerCy;
  preloadRadius = targetRadius;
  preloadActive = true;

  preloadTimer = setTimeout(() => {
    preloadTimer = null;
    processPreloadTurn(sessionId);
  }, 0);
}

function prewarmFrontierRing(centerX: number, centerY: number, dirX: number, dirY: number): void {
  const centerCx = Math.floor(centerX) >> CHUNK_SHIFT;
  const centerCy = Math.floor(centerY) >> CHUNK_SHIFT;
  const base = chunks.getRadius();
  const t0 = performance.now();

  // Prioritize chunks ahead of the player's flight/movement direction first
  const hasDir = Math.abs(dirX) + Math.abs(dirY) > 0.5;
  const nx = hasDir ? dirX / (Math.hypot(dirX, dirY) || 1) : 0;
  const ny = hasDir ? dirY / (Math.hypot(dirX, dirY) || 1) : 0;

  for (let r = base + 1; r <= base + 2; r++) {
    let bestCx = 0;
    let bestCy = 0;
    let bestScore = -1e9;
    let found = false;

    for (let dy = -r; dy <= r; dy++) {
      const edgeRow = dy === -r || dy === r;
      const step = edgeRow ? 1 : r * 2;
      for (let dx = -r; dx <= r; dx += step) {
        const cx = centerCx + dx;
        const cy = centerCy + dy;
        if (chunks.isChunkCachedOrLoaded(cx, cy)) continue;
        const score = hasDir ? dx * nx + dy * ny : 0;
        if (!found || score > bestScore) {
          found = true;
          bestScore = score;
          bestCx = cx;
          bestCy = cy;
        }
      }
    }

    if (found) {
      chunks.prewarmChunk(bestCx, bestCy);
      if (performance.now() - t0 > 5) return;
      r--; // check if another chunk in this same ring fits in budget
    }
  }
}
ctx.onmessage = (ev: MessageEvent<WorkerCommand>) => {
  const cmd = ev.data;

  switch (cmd.type) {
    case 'init': {
      chunks = new ChunkManager(cmd.seed, cmd.chunkRadius);
      chunks.setBorderChunks(worldBorderChunks);
      physics = new PhysicsEngine(chunks, cmd.structuralCollapse);
      recycledBuffers.length = 0;
      startPreload(cmd.centerX, cmd.centerY, cmd.chunkRadius);
      break;
    }

    case 'set_border': {
      worldBorderChunks = cmd.halfWidthChunks;
      chunks.setBorderChunks(worldBorderChunks);
      break;
    }

    case 'set_world_gen': {
      chunks.setWorldGenConfig(cmd.config);
      break;
    }

    case 'return_buffer': {
      if (cmd.buffer && cmd.buffer.byteLength > 0 && recycledBuffers.length < 3) {
        recycledBuffers.push(cmd.buffer);
      }
      break;
    }

    case 'set_settings': {
      const radiusChanged = chunks.getRadius() !== cmd.chunkRadius;
      if (radiusChanged) {
        chunks.setRadius(cmd.chunkRadius);
        recycledBuffers.length = 0;
      }
      physics.structuralCollapse = cmd.structuralCollapse;
      if (radiusChanged && preloadActive) {
        startPreload(lastPreloadX, lastPreloadY);
      }
      break;
    }

    case 'reset_world': {
      chunks.setSeed(cmd.seed);
      physics.resetState();
      startPreload(cmd.centerX, cmd.centerY);
      break;
    }

    case 'preload': {
      startPreload(cmd.centerX, cmd.centerY);
      break;
    }

    case 'step': {
      lastTimeOfDay = cmd.timeOfDay;
      if (preloadActive) {
        break;
      }
      const moveDx = cmd.centerX - lastStepX;
      const moveDy = cmd.centerY - lastStepY;
      lastStepX = cmd.centerX;
      lastStepY = cmd.centerY;

      // Cap synchronous generation per step to 1 chunk so fast flight NEVER stutters;
      // cached chunks restore instantaneously with zero cap, and 9x9 margin hides outer-ring fill.
      chunks.updateCenter(cmd.centerX, cmd.centerY, undefined, 1);
      const events = physics.step(cmd.weather);
      prewarmFrontierRing(cmd.centerX, cmd.centerY, moveDx, moveDy);
      emitFrameSnapshot(cmd.timeOfDay, events);
      break;
    }

    case 'brush':
      physics.applyBrush(cmd.x, cmd.y, cmd.radius, cmd.mat, cmd.shape, cmd.density);
      break;

    case 'line':
      physics.applyLine(cmd.x0, cmd.y0, cmd.x1, cmd.y1, cmd.radius, cmd.mat);
      break;

    case 'rect':
      physics.applyRect(cmd.x0, cmd.y0, cmd.x1, cmd.y1, cmd.mat, cmd.filled);
      break;

    case 'flood':
      physics.applyFlood(cmd.x, cmd.y, cmd.mat, cmd.maxCells);
      break;

    case 'spawn_structure': {
      stampStructureAt(cmd.kind, cmd.x, cmd.y, chunks.getSeed(), (wx, wy, mat, temp = 20) => {
        chunks.setCell(wx, wy, packCell(mat, temp, hashVariant(wx, wy)));
      });
      break;
    }

    case 'thermal_brush':
      physics.applyThermalBrush(cmd.x, cmd.y, cmd.radius, cmd.deltaTemp);
      break;

    case 'wind_brush':
      physics.applyWindBrush(cmd.x, cmd.y, cmd.radius, cmd.vx, cmd.vy);
      break;

    case 'gravity_flip':
      physics.addGravityFlipZone(cmd.x, cmd.y, cmd.radius, cmd.durationTicks);
      break;

    case 'ray_heat':
      physics.applyRayHeat(cmd.x0, cmd.y0, cmd.x1, cmd.y1, cmd.power, cmd.stage);
      break;

    case 'beam':
      physics.applyBeam(cmd.x0, cmd.y0, cmd.x1, cmd.y1, cmd.width, cmd.power, cmd.stage);
      break;

    case 'cryo_cone':
      physics.applyCryoCone(cmd.x, cmd.y, cmd.dirX, cmd.dirY, cmd.range, cmd.spread, cmd.power);
      break;

    case 'wind_cone':
      physics.applyWindCone(cmd.x, cmd.y, cmd.dirX, cmd.dirY, cmd.range, cmd.spread, cmd.power);
      break;

    case 'shockwave':
      physics.applyShockwave(cmd.x, cmd.y, cmd.radius, cmd.power, cmd.heat, cmd.stage);
      break;

    case 'aura':
      physics.applyAura(cmd.x, cmd.y, cmd.radius, cmd.power, cmd.stage);
      break;

    case 'wake':
      physics.applyWake(cmd.x, cmd.y, cmd.vx, cmd.vy, cmd.radius, cmd.power);
      break;

    case 'telekinesis_grip':
      physics.updateTelekinesisGrip(
        cmd.x,
        cmd.y,
        cmd.radius,
        cmd.targetX,
        cmd.targetY,
        cmd.compress,
        cmd.power,
        cmd.stage
      );
      break;

    case 'telekinesis_release':
      physics.releaseTelekinesis(cmd.vx, cmd.vy, cmd.isMeteor, cmd.power);
      break;

    case 'gravity_well':
      physics.applyGravityWell(cmd.x, cmd.y, cmd.radius, cmd.strength, cmd.release);
      break;

    case 'pebble_lift':
      physics.applyPebbleLift(cmd.x, cmd.y, cmd.radius, cmd.strength);
      break;

    case 'lightning_bolt':
      physics.applyLightningBolt(cmd.x0, cmd.y0, cmd.x1, cmd.y1, cmd.power, cmd.stage);
      break;

    case 'solar_flare':
      physics.spawnSolarFlare(cmd.x, cmd.y, cmd.vx, cmd.vy, cmd.radius, cmd.power, cmd.stage);
      break;

    case 'void_rift':
      physics.applyVoidRift(cmd.x, cmd.y, cmd.radius, cmd.power, cmd.stage);
      break;
  }
};

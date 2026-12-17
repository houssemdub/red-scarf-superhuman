import './styles.css';
import { AudioFrameInput, SoundEngine } from './audio/soundEngine.ts';
import { EcosystemManager, type ShockwaveSource, type WildlifeEntity } from './ecosystem/ecosystem.ts';
import { InputManager } from './input/inputManager.ts';
import { CloneAgent } from './player/cloneAgent.ts';
import type { PoseSnapshot } from './player/ikRig.ts';
import { PlayerController, type PlayerAudioCue } from './player/playerController.ts';
import { PowerSystem, type ActiveVFX, type PowerAudioCue } from './powers/powerSystem.ts';
import {
  OverlayRenderer,
  type OverlayAfterimage,
  type OverlayBeamVFX,
  type OverlayCloneState,
  type OverlayConeVFX,
  type OverlayParticleVFX,
  type OverlayRigView,
  type OverlayRingVFX,
  type OverlaySandboxPreview,
  type OverlayVFX,
  type OverlayWildlife,
} from './render/overlayRenderer.ts';
import { WebGLRenderer } from './render/webglRenderer.ts';
import { MATERIAL_DEFS, Mat } from './sim/materials.ts';
import { SimWorkerBridge } from './sim/workerBridge.ts';
import {
  EVOLUTION_STAGES,
  Y_CAVES_START,
  Y_DEEP_CORE,
  Y_LAVA_FLOOR,
  Y_LAVA_SEA,
  Y_SPACE,
  Y_TROPOSPHERE,
  Y_VOID_START,
  Y_WORLD_TOP,
  createDefaultSettings,
  type GameSettings,
  type PowerId,
  type WorkerCommand,
} from './types.ts';
import { CloneMenu } from './ui/cloneMenu.ts';
import { HUD } from './ui/hud.ts';
import { LoadingScreen } from './ui/loadingScreen.ts';
import { SandboxDrawer, type SandboxState, type TeleportDestination } from './ui/sandboxDrawer.ts';
import { SettingsModal } from './ui/settingsModal.ts';
import { getBiomeAt, getSpawnCampY, getSurfaceY } from './world/worldGen.ts';

const SETTINGS_STORAGE_KEY = 'red-scarf-settings-v1';
function randomSeed(): number {
  return Math.floor(Math.random() * 900000) + 100000;
}

const MAT_COLOR_LOOKUP = new Map<Mat, string>();
for (const d of MATERIAL_DEFS) {
  MAT_COLOR_LOOKUP.set(d.id, d.color);
}

function loadSettings(): GameSettings {
  const defaults = createDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      controls: {
        ...defaults.controls,
        ...(parsed.controls ?? {}),
        bindings: {
          ...defaults.controls.bindings,
          ...(parsed.controls?.bindings ?? {}),
        },
      },
      graphics: { ...defaults.graphics, ...(parsed.graphics ?? {}) },
      simulation: {
        ...defaults.simulation,
        ...(parsed.simulation ?? {}),
        chunkRadius:
          parsed.simulation?.chunkRadius === 2 ||
          parsed.simulation?.chunkRadius === 3 ||
          parsed.simulation?.chunkRadius === 4 ||
          parsed.simulation?.chunkRadius === 5
            ? parsed.simulation.chunkRadius
            : defaults.simulation.chunkRadius,
      },
      worldGen: { ...defaults.worldGen, ...(parsed.worldGen ?? {}) },
      audio: { ...defaults.audio, ...(parsed.audio ?? {}) },
    };
  } catch {
    return defaults;
  }
}

function saveSettings(s: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(s));
  } catch {
    // Ignore storage errors in private browsing
  }
}

function poseToOverlayRig(p: PoseSnapshot, eyeDir?: { x: number; y: number }): OverlayRigView {
  const hipOff = 1.0;
  return {
    head: p.head,
    neck: p.neck,
    pelvis: p.pelvis,
    shoulderL: p.shoulders[0],
    elbowL: p.elbows[0],
    handL: p.hands[0],
    shoulderR: p.shoulders[1],
    elbowR: p.elbows[1],
    handR: p.hands[1],
    hipL: { x: p.pelvis.x - hipOff, y: p.pelvis.y + 0.2 },
    kneeL: p.knees[0],
    footL: p.feet[0],
    hipR: { x: p.pelvis.x + hipOff, y: p.pelvis.y + 0.2 },
    kneeR: p.knees[1],
    footR: p.feet[1],
    facing: p.facing,
    eyeDir,
  };
}

function buildAfterimages(
  rigAfterimages: PlayerController['rig']['afterimages'],
  stage: PlayerController['state']['evolutionStage'],
  enabled: boolean
): OverlayAfterimage[] {
  if (!enabled) return [];
  const out: OverlayAfterimage[] = [];
  for (const a of rigAfterimages) {
    if (a.alpha > 0.03) {
      out.push({
        x: a.pelvis.x,
        y: a.pelvis.y,
        alpha: a.alpha,
        rig: poseToOverlayRig(a),
        stage,
      });
    }
  }
  return out;
}

function convertActiveVfxToOverlay(
  vfxList: readonly ActiveVFX[],
  sim: SimWorkerBridge,
  extraRings: OverlayRingVFX[],
  extraParticles: OverlayParticleVFX[]
): { overlayVfx: OverlayVFX; eyeDir?: { x: number; y: number } } {
  const beams: OverlayBeamVFX[] = [];
  const cones: OverlayConeVFX[] = [];
  const rings: OverlayRingVFX[] = [...extraRings];
  const portals: Array<{ x: number; y: number; radius: number; color: string; coreColor: string }> = [];
  const meteors: Array<{ x: number; y: number; vx: number; vy: number; radius: number; age: number }> = [];
  const discs: Array<{ x: number; y: number; radius: number; age: number }> = [];
  const kiBlasts: Array<{ x: number; y: number; vx: number; vy: number; radius: number; color: string; age: number; seed: number; heavy: boolean }> = [];
  const kiMuzzles: Array<{ x: number; y: number; angle: number; radius: number; age: number; maxAge: number; seed: number }> = [];
  const kiImpacts: Array<{ x: number; y: number; radius: number; age: number; maxAge: number; seed: number; heavy: boolean }> = [];
  const kiSparks: OverlayParticleVFX[] = [];
  const friezaOrbs: Array<{ x: number; y: number; radius: number; charge: number }> = [];
  const lightningBolts: Array<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    alpha: number;
    color: string;
  }> = [];
  const overlayVfx: OverlayVFX = {
    beams,
    cones,
    rings,
    particles: extraParticles,
    lightningBolts,
    portals,
    meteors,
    discs,
    kiBlasts,
    kiMuzzles,
    kiImpacts,
    kiSparks,
    friezaOrbs,
  };
  let eyeDir: { x: number; y: number } | undefined;

  for (const v of vfxList) {
    switch (v.kind) {
      case 'heat_vision': {
        beams.push({
          x0: v.x0,
          y0: v.y0,
          x1: v.x1,
          y1: v.y1,
          width: 1.4 + (v.power / 100) * 2.0,
          color: '#ff2b2b',
          coreColor: '#fff6cc',
          alpha: v.intensity,
          kind: 'heat_vision',
        });
        beams.push({
          x0: v.eye2X,
          y0: v.eye2Y,
          x1: v.x1,
          y1: v.y1,
          width: 1.2 + (v.power / 100) * 1.8,
          color: '#ff4229',
          coreColor: '#ffffff',
          alpha: v.intensity,
          kind: 'heat_vision',
        });
        overlayVfx.heatVisionActive = true;
        overlayVfx.heatVisionTarget = { x: v.x1, y: v.y1 };
        const edx = v.x1 - v.x0;
        const edy = v.y1 - v.y0;
        const elen = Math.hypot(edx, edy) || 1;
        eyeDir = { x: edx / elen, y: edy / elen };
        break;
      }
      case 'energy_charge':
        overlayVfx.chargeSphere = {
          x: v.x,
          y: v.y,
          radius: v.radius,
          charge: v.charge,
          color: v.color,
        };
        break;
      case 'energy_beam':
        beams.push({
          x0: v.x0,
          y0: v.y0,
          x1: v.x1,
          y1: v.y1,
          width: v.width,
          color: v.color,
          coreColor: '#ffffff',
          alpha: v.alpha,
          kind: 'energy_beam',
        });
        break;
      case 'cryo_cone':
        cones.push({
          x: v.x,
          y: v.y,
          dirX: v.dirX,
          dirY: v.dirY,
          range: v.range,
          spread: v.spread,
          alpha: 0.78,
          kind: 'cryo',
        });
        break;
      case 'wind_cone':
        cones.push({
          x: v.x,
          y: v.y,
          dirX: v.dirX,
          dirY: v.dirY,
          range: v.range,
          spread: v.spread,
          alpha: 0.65,
          kind: 'wind',
        });
        break;
      case 'telekinesis':
        overlayVfx.telekinesis = {
          active: v.active,
          x: sim.tkCount > 0 ? sim.tkX : v.targetX,
          y: sim.tkCount > 0 ? sim.tkY : v.targetY,
          radius: v.radius,
          count: sim.tkCount,
          compressed: Math.max(v.compressed, sim.tkCompressed),
        };
        break;
      case 'gravity_well':
        overlayVfx.gravityWell = {
          active: true,
          x: v.x,
          y: v.y,
          radius: v.radius,
          strength: v.strength,
        };
        break;
      case 'aura_bubble':
        overlayVfx.protectiveAura = {
          active: true,
          x: v.x,
          y: v.y,
          radius: v.radius,
          intensity: 0.65 + (v.power / 100) * 0.35,
        };
        break;
      case 'portal':
        portals.push({
          x: v.x,
          y: v.y,
          radius: v.radius,
          color: v.color,
          coreColor: v.coreColor,
        });
        break;
      case 'meteor':
        meteors.push({
          x: v.x,
          y: v.y,
          vx: v.vx,
          vy: v.vy,
          radius: v.radius,
          age: v.age,
        });
        break;
      case 'disc':
        discs.push({
          x: v.x,
          y: v.y,
          radius: v.radius,
          age: v.age,
        });
        break;
      case 'ki_blast':
        kiBlasts.push({
          x: v.x,
          y: v.y,
          vx: v.vx,
          vy: v.vy,
          radius: v.radius,
          color: v.color,
          age: v.age,
          seed: v.seed,
          heavy: v.heavy,
        });
        break;
      case 'ki_muzzle':
        kiMuzzles.push({
          x: v.x,
          y: v.y,
          angle: v.angle,
          radius: v.radius,
          age: v.age,
          maxAge: v.maxAge,
          seed: v.seed,
        });
        break;
      case 'ki_impact':
        kiImpacts.push({
          x: v.x,
          y: v.y,
          radius: v.radius,
          age: v.age,
          maxAge: v.maxAge,
          seed: v.seed,
          heavy: v.heavy,
        });
        break;
      case 'ki_spark':
        kiSparks.push({
          x: v.x,
          y: v.y,
          vx: v.vx,
          vy: v.vy,
          size: v.size,
          alpha: v.alpha,
          color: v.color,
          kind: 'ki',
        });
        break;
      case 'frieza_orb':
        friezaOrbs.push({
          x: v.x,
          y: v.y,
          radius: v.radius,
          charge: v.charge,
        });
        break;
      case 'blink_flash':
        overlayVfx.blinkFlash = {
          x0: v.x0,
          y0: v.y0,
          x1: v.x1,
          y1: v.y1,
          alpha: v.alpha,
        };
        break;
      case 'shockwave_ring':
        extraRings.push({
          x: v.x,
          y: v.y,
          radius: v.radius,
          maxRadius: v.maxRadius,
          alpha: v.alpha,
          color: v.color,
          lineWidth: v.heat ? 3 : 2,
        });
        break;
      case 'mach_cone': {
        const spd = Math.hypot(v.vx, v.vy) || 1;
        overlayVfx.machCone = {
          active: true,
          x: v.x,
          y: v.y,
          dirX: v.vx / spd,
          dirY: v.vy / spd,
          intensity: v.intensity,
        };
        break;
      }
      case 'lightning_bolt':
        lightningBolts.push({
          x0: v.x0,
          y0: v.y0,
          x1: v.x1,
          y1: v.y1,
          alpha: v.alpha,
          color: v.color,
        });
        break;
      case 'solar_charge':
        overlayVfx.solarCharge = {
          x: v.x,
          y: v.y,
          radius: v.radius,
          charge: v.charge,
        };
        break;
      case 'void_rift':
        overlayVfx.voidRift = {
          active: true,
          x: v.x,
          y: v.y,
          radius: v.radius,
          age: v.age,
        };
        break;
    }
  }

  return { overlayVfx, eyeDir };
}

function wildlifeToOverlay(list: readonly WildlifeEntity[]): OverlayWildlife[] {
  const out: OverlayWildlife[] = new Array(list.length);
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    out[i] = {
      kind: e.kind === 'grazer' ? 'deer' : e.kind,
      x: e.x,
      y: e.y,
      vx: e.vx,
      vy: e.vy,
      phase: e.phase,
      scale: e.size,
      color: e.color,
      grazing: e.grazing,
      perched: e.perched,
      visible: e.visible,
    };
  }
  return out;
}

function bootstrap(): void {
  const glCanvas = document.getElementById('gl-canvas') as HTMLCanvasElement | null;
  const overlayCanvas = document.getElementById('overlay-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root') as HTMLElement | null;
  if (!glCanvas || !overlayCanvas || !uiRoot) {
    throw new Error('Red Scarf root DOM elements missing.');
  }

  let settings = loadSettings();
  let worldSeed = randomSeed();

  const sandboxState: SandboxState = {
    tool: 'brush',
    material: Mat.SAND,
    brushShape: 'circle',
    brushRadius: 8,
    sprayDensity: 0.85,
    timeOfDay: 0.34,
    weather: 'clear',
    seed: worldSeed,
    structureKind: 8,
  };

  // Flattened spawn campsite Y (hero spawns meditating calmly above campfire with tent nearby)
  const initialCampY = getSpawnCampY(worldSeed);
  const spawnX = 0;
  const spawnY = initialCampY - 17;

  // Core systems
  const input = new InputManager(settings.controls.preset, settings.controls.bindings, false);
  input.attach(overlayCanvas);

  const rendererGL = new WebGLRenderer(glCanvas);
  const rendererOverlay = new OverlayRenderer(overlayCanvas);
  const sound = new SoundEngine();
  sound.applySettings(settings.audio);

  const player = new PlayerController(spawnX, spawnY);
  const powers = new PowerSystem();
  const cloneAgent = new CloneAgent();
  const ecosystem = new EcosystemManager();

  // Minecraft-style 7x7 chunk loading overlay (blocks physics until initial chunks are preloaded!)
  const loadingScreen = new LoadingScreen(uiRoot);
  let isLoading = true;
  let pendingSpawnMode: 'camp_meditate' | 'surface' | 'air' = 'camp_meditate';
  let pendingSpawnX = spawnX;
  let pendingHintY = initialCampY;
  let pendingFlyOnReady = false;

  // Camera state
  let camX = spawnX;
  let camY = spawnY;
  let shakeTrauma = 0;
  let hitstopTimer = 0;

  // Transient particles & rings
  const extraRings: OverlayRingVFX[] = [];
  const extraParticles: OverlayParticleVFX[] = [];
  const activeShockwaves: ShockwaveSource[] = [];
  // Reused each frame: Mach cone ring + any live detonation rings, for screen-space refraction.
  const refractionShocks: Array<{ x: number; y: number; radius: number; strength: number }> = [];

  // Sim worker bridge
  let lastUploadedFrame = -1;
  const sim = new SimWorkerBridge((bridge) => {
    const snap = bridge.getSnapshot();
    // Nothing changed this tick: keep the existing texture, upload nothing.
    if (!snap || bridge.frameVersion === lastUploadedFrame) return;
    if (bridge.dirtyW <= 0 || bridge.dirtyH <= 0) return;
    lastUploadedFrame = bridge.frameVersion;
    rendererGL.uploadGrid(snap, bridge.width, bridge.height, {
      x: bridge.dirtyX,
      y: bridge.dirtyY,
      w: bridge.dirtyW,
      h: bridge.dirtyH,
    });
  });

  const finishWorldLoad = (): void => {
    if (!isLoading) return;
    if (pendingSpawnMode === 'camp_meditate') {
      player.spawnMeditatingAboveCampfire(sim, pendingSpawnX, pendingHintY);
    } else if (pendingSpawnMode === 'surface') {
      player.snapToGround(sim, pendingSpawnX, pendingHintY);
      player.state.flying = false;
      player.state.hovering = false;
    } else {
      player.resetAt(pendingSpawnX, pendingHintY);
      player.state.flying = pendingFlyOnReady;
    }
    camX = player.state.x;
    camY = player.state.y - 4;

    if (cloneAgent.isSpawned()) {
      cloneAgent.recallNear(player.state.x, player.state.y, player.state.facing, sim);
    }

    // Immediately populate initial sparse wildlife around the loaded world
    ecosystem.syncActiveChunks(
      worldSeed,
      player.state.x,
      player.state.y,
      settings.simulation.chunkRadius,
      sim,
      settings.simulation.wildlifeDensity
    );

    isLoading = false;
    loadingScreen.hide();
  };

  sim.setLoadProgressListener((msg) => {
    loadingScreen.updateProgress(msg);
    if (msg.done) {
      finishWorldLoad();
    }
  });

  loadingScreen.show('PRELOADING WORLD');
  sim.setBorder(settings.simulation.worldBorder);
  sim.init(
    worldSeed,
    settings.simulation.chunkRadius,
    settings.simulation.structuralCollapse,
    spawnX,
    initialCampY
  );

  // Unlock procedural Web Audio on first user interaction
  const unlockAudio = (): void => {
    sound.unlock();
  };
  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });

  // Drag state for Sandbox geometry tools (Line / Rect)
  let dragStartWorldX = 0;
  let dragStartWorldY = 0;
  let isDraggingShape = false;
  let prevBrushWorldX = 0;
  let prevBrushWorldY = 0;
  let isPainting = false;

  // Resize tracking
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let viewDpr = Math.min(window.devicePixelRatio || 1, 2);

  // UI Components
  const hud = new HUD(uiRoot, {
    onSelectPower: (power: PowerId) => {
      powers.selectPowerAndClose(power);
      sound.playBlink();
    },
    onToggleWheel: () => {
      if (isLoading || settingsModal.isOpen()) return;
      if (powers.wheel.open) {
        powers.closeWheel(false);
      } else {
        powers.openWheelFromUI(viewW, viewH);
      }
    },
    onZoomChange: (zoom: number) => {
      settings.graphics.zoom = Math.max(1, Math.min(8, zoom));
    },
    onToggleCloneMenu: () => {
      const next = cloneMenu.toggle();
      if (next) sandboxDrawer.setOpen(false);
    },
  });

  const cloneMenu = new CloneMenu(uiRoot, cloneAgent.getSnapshot(), {
    onSpawnToggle: () => {
      if (cloneAgent.isSpawned()) {
        cloneAgent.despawn();
      } else {
        cloneAgent.spawnNear(player.state.x, player.state.y, player.state.facing, sim);
        sound.playBlink();
      }
      cloneMenu.update(cloneAgent.getSnapshot());
    },
    onRecall: () => {
      cloneAgent.recallNear(player.state.x, player.state.y, player.state.facing, sim);
      sound.playBlink();
      cloneMenu.update(cloneAgent.getSnapshot());
    },
    onSwapPlaces: () => {
      if (!cloneAgent.isSpawned()) return;
      const hx = player.state.x;
      const hy = player.state.y;
      const cx = cloneAgent.controller.state.x;
      const cy = cloneAgent.controller.state.y;
      player.state.x = cx;
      player.state.y = cy;
      player.scarf.reset(cx, cy - 2.6, player.state.facing);
      cloneAgent.controller.state.x = hx;
      cloneAgent.controller.state.y = hy;
      cloneAgent.controller.scarf.reset(hx, hy - 2.6, cloneAgent.controller.state.facing);
      sound.playBlink();
      extraRings.push({ x: hx, y: hy - 4, radius: 3, maxRadius: 20, alpha: 0.85, color: '#38a8ff', lineWidth: 2 });
      extraRings.push({ x: cx, y: cy - 4, radius: 3, maxRadius: 20, alpha: 0.85, color: '#ef2b34', lineWidth: 2 });
      cloneMenu.update(cloneAgent.getSnapshot());
    },
    onAnchorHere: () => {
      cloneAgent.setAnchorHere();
      cloneMenu.update(cloneAgent.getSnapshot());
    },
    onTriggerAttack: () => {
      cloneAgent.triggerAttackBurst();
      cloneMenu.update(cloneAgent.getSnapshot());
    },
    onTriggerShockwave: () => {
      cloneAgent.triggerShockwave();
      cloneMenu.update(cloneAgent.getSnapshot());
    },
    onPatchConfig: (patch) => {
      cloneAgent.patchConfig(patch);
      cloneMenu.update(cloneAgent.getSnapshot());
    },
    onResetConfig: () => {
      cloneAgent.resetConfig();
      cloneMenu.update(cloneAgent.getSnapshot());
    },
  });

  const teleportPlayer = (dest: TeleportDestination): void => {
    const px = Math.round(player.state.x);
    const surf = getSurfaceY(worldSeed, px);
    let ty = surf - 10;
    let shouldSnap = false;
    let flyAfter = false;

    if (dest === 'void') {
      ty = Y_VOID_START - 220;
      flyAfter = true;
    } else if (dest === 'space') {
      ty = Y_SPACE - 180;
      flyAfter = true;
    } else if (dest === 'sky') {
      ty = Y_TROPOSPHERE - 140;
      flyAfter = true;
    } else if (dest === 'surface') {
      ty = surf;
      shouldSnap = true;
    } else if (dest === 'caves') {
      ty = Y_CAVES_START + 220;
      flyAfter = true;
    } else if (dest === 'lava') {
      ty = Y_LAVA_SEA - 100;
      flyAfter = true;
    } else if (dest === 'core') {
      ty = Y_DEEP_CORE + 80;
      flyAfter = true;
    }

    isLoading = true;
    pendingSpawnMode = shouldSnap ? 'surface' : 'air';
    pendingSpawnX = px;
    pendingHintY = ty;
    pendingFlyOnReady = flyAfter;
    ecosystem.clear();
    loadingScreen.show(`LOADING ${dest.toUpperCase()}`);
    sim.preload(px, ty);
    sound.playBlink();
  };

  const resetEntireWorld = (customSeed?: number): void => {
    worldSeed =
      customSeed !== undefined && Number.isFinite(customSeed)
        ? Math.floor(customSeed)
        : Math.floor(Math.random() * 9000000) + 100000;
    sandboxState.seed = worldSeed;
    sandboxDrawer.syncState({ seed: worldSeed });
    const campY = getSpawnCampY(worldSeed);
    isLoading = true;
    pendingSpawnMode = 'camp_meditate';
    pendingSpawnX = 0;
    pendingHintY = campY;
    pendingFlyOnReady = false;
    ecosystem.clear();
    loadingScreen.show('PRELOADING NEW WORLD');
    if (cloneAgent.isSpawned()) {
      cloneAgent.despawn();
      cloneMenu.update(cloneAgent.getSnapshot());
    }
    sim.resetWorld(worldSeed, 0, campY);
  };

  const sandboxDrawer = new SandboxDrawer(uiRoot, sandboxState, {
    onChangeState: (patch) => {
      Object.assign(sandboxState, patch);
    },
    onTeleport: (dest) => teleportPlayer(dest),
    onNewSeed: (newSeed) => resetEntireWorld(newSeed),
    onToggle: (open) => {
      if (open) cloneMenu.setOpen(false);
    },
  });

  const settingsModal = new SettingsModal(uiRoot, settings, {
    onChange: (nextSettings) => {
      const prevChunkRadius = settings.simulation.chunkRadius;
      const prevCollapse = settings.simulation.structuralCollapse;
      const prevBorder = settings.simulation.worldBorder;
      settings = nextSettings;
      saveSettings(settings);
      input.applyBindings(settings.controls.preset, settings.controls.bindings, true);
      sound.applySettings(settings.audio);
      if (nextSettings.simulation.worldBorder !== prevBorder) {
        sim.setBorder(nextSettings.simulation.worldBorder);
      }
      sim.setWorldGen(nextSettings.worldGen);
      if (
        settings.simulation.chunkRadius !== prevChunkRadius ||
        settings.simulation.structuralCollapse !== prevCollapse
      ) {
        sim.setSettings(settings.simulation.chunkRadius, settings.simulation.structuralCollapse);
      }
    },
    onResetWorld: () => resetEntireWorld(),
  });

  const handleResize = (): void => {
    viewW = Math.max(1, window.innerWidth);
    viewH = Math.max(1, window.innerHeight);
    viewDpr = Math.min(window.devicePixelRatio || 1, 2);
    rendererGL.resize(Math.floor(viewW * viewDpr), Math.floor(viewH * viewDpr));
    rendererOverlay.resize(viewW, viewH, viewDpr);
  };
  handleResize();
  window.addEventListener('resize', handleResize);

  // Audio cue routing
  const playPlayerCue = (cue: PlayerAudioCue): void => {
    switch (cue.kind) {
      case 'sonic_boom':
        sound.playSonicBoom(cue.intensity);
        activeShockwaves.push({ x: cue.x, y: cue.y, radius: 90 });
        break;
      case 'super_jump':
      case 'jump':
      case 'wall_kick':
        sound.playJumpLaunch(cue.intensity);
        extraRings.push({
          x: cue.x,
          y: cue.y + 6,
          radius: 3,
          maxRadius: cue.kind === 'super_jump' ? 34 : 13,
          alpha: 0.7,
          color: '#e5eef8',
          lineWidth: cue.kind === 'super_jump' ? 2 : 1,
          aspect: 0.35,
        });
        break;
      case 'super_land':
      case 'land_heavy':
      case 'land_light':
        sound.playLandingImpact(cue.intensity);
        if (cue.kind !== 'land_light') {
          extraRings.push({
            x: cue.x,
            y: cue.y + 6,
            radius: 4,
            maxRadius: 20 + cue.intensity * 40,
            alpha: 0.85,
            color: '#f2e8dc',
            lineWidth: 2,
            aspect: 0.3,
          });
          activeShockwaves.push({ x: cue.x, y: cue.y, radius: 40 + cue.intensity * 65 });
        }
        break;
      case 'transform_ascend':
      case 'transform_descend': {
        const st = cue.stage ?? player.state.evolutionStage;
        const stMeta = EVOLUTION_STAGES[st] ?? EVOLUTION_STAGES[0];
        sound.playTransform(st);
        extraRings.push({
          x: cue.x,
          y: cue.y,
          radius: 5,
          maxRadius: 56 + st * 4,
          alpha: 0.95,
          color: stMeta.auraColor,
          lineWidth: 2.5,
        });
        activeShockwaves.push({ x: cue.x, y: cue.y, radius: 100 });
        break;
      }
      case 'air_brake':
      case 'dash':
        sound.playShockwave(cue.intensity * 0.55);
        extraRings.push({
          x: cue.x,
          y: cue.y,
          radius: 4,
          maxRadius: 24,
          alpha: 0.75,
          color: '#ffffff',
          lineWidth: 1.5,
        });
        break;
      default:
        break;
    }
  };

  const playPowerCue = (cue: PowerAudioCue): void => {
    switch (cue.kind) {
      case 'shockwave':
        sound.playShockwave(cue.intensity);
        activeShockwaves.push({ x: cue.x, y: cue.y, radius: 95 });
        break;
      case 'blink_dash':
        sound.playBlink();
        break;
      case 'cryo_breath':
        sound.playCryoBurst();
        break;
      case 'beam_fire':
        sound.playSonicBoom(Math.min(1, cue.intensity));
        activeShockwaves.push({ x: cue.x, y: cue.y, radius: 120 });
        break;
      case 'telekinesis_throw':
        sound.playJumpLaunch(cue.intensity);
        break;
      case 'lightning_strike':
        sound.playSonicBoom(Math.min(1, cue.intensity * 0.75));
        activeShockwaves.push({ x: cue.x, y: cue.y, radius: 85 });
        break;
      case 'solar_flare':
        sound.playExplosion(Math.min(1, cue.intensity));
        activeShockwaves.push({ x: cue.x, y: cue.y, radius: 105 });
        break;
      case 'void_rift':
        sound.playShockwave(cue.intensity * 0.35);
        break;
      default:
        break;
    }
  };

  // Sandbox tool interaction
  const handleSandboxTools = (commands: WorkerCommand[]): void => {
    if (!sandboxDrawer.isOpen() || settingsModal.isOpen() || powers.wheel.open || isLoading) {
      isDraggingShape = false;
      isPainting = false;
      return;
    }

    const wx = Math.round(input.mouseWorldX);
    const wy = Math.round(input.mouseWorldY);
    const tool = sandboxState.tool;

    if (tool === 'inspect') return;

    if (tool === 'structure') {
      if (input.mouseLeftPressed) {
        commands.push({
          type: 'spawn_structure',
          x: wx,
          y: wy,
          kind: sandboxState.structureKind,
        });
      }
      return;
    }

    if (tool === 'line' || tool === 'rect_fill' || tool === 'rect_hollow') {
      if (input.mouseLeftPressed) {
        dragStartWorldX = wx;
        dragStartWorldY = wy;
        isDraggingShape = true;
      } else if (input.mouseLeftReleased && isDraggingShape) {
        isDraggingShape = false;
        if (tool === 'line') {
          commands.push({
            type: 'line',
            x0: dragStartWorldX,
            y0: dragStartWorldY,
            x1: wx,
            y1: wy,
            radius: Math.max(1, Math.round(sandboxState.brushRadius * 0.45)),
            mat: sandboxState.material,
          });
        } else {
          commands.push({
            type: 'rect',
            x0: dragStartWorldX,
            y0: dragStartWorldY,
            x1: wx,
            y1: wy,
            mat: sandboxState.material,
            filled: tool === 'rect_fill',
          });
        }
      }
      return;
    }

    if (tool === 'flood') {
      if (input.mouseLeftPressed) {
        commands.push({
          type: 'flood',
          x: wx,
          y: wy,
          mat: sandboxState.material,
          maxCells: 6000,
        });
      }
      return;
    }

    if (input.mouseLeft) {
      const r = sandboxState.brushRadius;
      if (tool === 'brush') {
        if (isPainting && Math.hypot(wx - prevBrushWorldX, wy - prevBrushWorldY) > 2) {
          commands.push({
            type: 'line',
            x0: prevBrushWorldX,
            y0: prevBrushWorldY,
            x1: wx,
            y1: wy,
            radius: r,
            mat: sandboxState.material,
          });
        } else {
          commands.push({
            type: 'brush',
            x: wx,
            y: wy,
            radius: r,
            mat: sandboxState.material,
            shape: sandboxState.brushShape,
            density: sandboxState.sprayDensity,
          });
        }
        prevBrushWorldX = wx;
        prevBrushWorldY = wy;
        isPainting = true;
      } else if (tool === 'heat') {
        commands.push({ type: 'thermal_brush', x: wx, y: wy, radius: r, deltaTemp: 180 });
      } else if (tool === 'cool') {
        commands.push({ type: 'thermal_brush', x: wx, y: wy, radius: r, deltaTemp: -160 });
      } else if (tool === 'wind') {
        const vx = isPainting ? (wx - prevBrushWorldX) * 2.5 : 0;
        const vy = isPainting ? (wy - prevBrushWorldY) * 2.5 : -6;
        commands.push({ type: 'wind_brush', x: wx, y: wy, radius: r * 1.4, vx, vy });
        prevBrushWorldX = wx;
        prevBrushWorldY = wy;
        isPainting = true;
      } else if (tool === 'gravity_flip' && input.mouseLeftPressed) {
        commands.push({ type: 'gravity_flip', x: wx, y: wy, radius: r * 2.2, durationTicks: 300 });
      }
    } else {
      isPainting = false;
    }
  };

  // Main animation loop
  let prevTimeMs = performance.now();
  let elapsedSec = 0;
  let simAccum = 0;
  let ecoSyncAccum = 0;
  let fpsSmooth = 60;

  const frame = (nowMs: number): void => {
    requestAnimationFrame(frame);

    const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - prevTimeMs) * 0.001));
    prevTimeMs = nowMs;
    fpsSmooth = fpsSmooth * 0.92 + (1 / rawDt) * 0.08;

    // Pause gameplay cleanly while Minecraft-style chunk loader is active
    if (isLoading) {
      input.endFrame();
      return;
    }

    // UI toggles
    if (!settingsModal.isRebinding()) {
      if (input.wasPressed('settings')) {
        if (powers.wheel.open) {
          powers.closeWheel(false);
        } else {
          settingsModal.toggle();
        }
      }
      if (!settingsModal.isOpen() && input.wasPressed('sandboxDrawer')) {
        sandboxDrawer.toggle();
      }
    }

    const uiPaused = settingsModal.isOpen();
    const zoom = settings.graphics.zoom;
    input.updateMouseWorld(camX, camY, zoom, viewW, viewH);

    // Slow-motion time scale driven directly by unified PowerSystem.wheel
    const wheelTimeScale = powers.wheel.open ? powers.wheel.timeScale : 1.0;
    let simDt = uiPaused ? 0 : rawDt * wheelTimeScale;
    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - rawDt);
      simDt *= 0.12;
    }
    elapsedSec += simDt;

    // Gentle day/night progression (~12 minutes per full cycle)
    if (!uiPaused) {
      sandboxState.timeOfDay = (sandboxState.timeOfDay + simDt / 720) % 1;
    }

    const frameCommands: WorkerCommand[] = [];
    let powerOut = {
      commands: [] as WorkerCommand[],
      vfx: [] as ActiveVFX[],
      audioCues: [] as PowerAudioCue[],
      shake: 0,
      timeScale: 1,
      aimingPower: false,
      castingDualHand: false,
    };

    let cloneVfxList: ActiveVFX[] = [];

    if (!uiPaused) {
      const sandboxToolActive = sandboxDrawer.isOpen();

      // Update powers & unified dual-mode Tap/Hold Radial Wheel
      powerOut = powers.update(input, player, sim, simDt, {
        viewWidth: viewW,
        viewHeight: viewH,
        sandboxToolActive,
        tkCompressed: sim.tkCompressed,
        tkCount: sim.tkCount,
        rawDt,
      });

      // Update protagonist physics, IK rig, Verlet scarf, meditation, and evolution
      const playerOut = player.update(input, sim, simDt, {
        sandboxUnlockForms: settings.simulation.sandboxUnlockForms,
        scrollThrottleStep: settings.controls.scrollThrottleStep,
        aimX: input.mouseWorldX,
        aimY: input.mouseWorldY,
        aimingPower: powerOut.aimingPower,
        castingDualHand: powerOut.castingDualHand,
        onSuperLanding: (lx, ly, impact, radius) => {
          activeShockwaves.push({ x: lx, y: ly, radius });
          for (let i = 0; i < 12; i++) {
            const ang = Math.PI + (Math.random() - 0.5) * Math.PI * 0.9;
            const spd = (30 + Math.random() * 75) * Math.min(2, impact);
            extraParticles.push({
              x: lx + (Math.random() - 0.5) * 8,
              y: ly + 5,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 16,
              size: 1.0,
              alpha: 0.9,
              color: '#d8cfc4',
              kind: 'dust',
            });
          }
        },
      });

      // World border: hero cannot cross the bedrock wall or leave the vertical world.
      if (settings.simulation.worldBorder > 0) {
        const lim = Math.max(1, Math.round(settings.simulation.worldBorder / 128)) * 128 - 4;
        if (player.state.x > lim) {
          player.state.x = lim;
          if (player.state.vx > 0) player.state.vx = 0;
        } else if (player.state.x < -lim) {
          player.state.x = -lim;
          if (player.state.vx < 0) player.state.vx = 0;
        }
      }
      const topLim = Y_WORLD_TOP + 10;
      const bottomLim = Y_LAVA_FLOOR - 12;
      if (player.state.y < topLim) {
        player.state.y = topLim;
        if (player.state.vy < 0) player.state.vy = 0;
      } else if (player.state.y > bottomLim) {
        player.state.y = bottomLim;
        if (player.state.vy > 0) player.state.vy = 0;
      }

      // Update autonomous Blue-Scarf Clone if spawned
      if (cloneAgent.isSpawned()) {
        const cloneOut = cloneAgent.update(
          {
            x: player.state.x,
            y: player.state.y,
            vx: player.state.vx,
            vy: player.state.vy,
            facing: player.state.facing,
            flying: player.state.flying,
            meditating: player.state.meditating,
            stage: player.state.evolutionStage,
            aimX: input.mouseWorldX,
            aimY: input.mouseWorldY,
            attacking: !sandboxToolActive && !powers.wheel.open && input.mouseLeft,
          },
          sim,
          simDt
        );
        if (settings.simulation.worldBorder > 0) {
          const lim = Math.max(1, Math.round(settings.simulation.worldBorder / 128)) * 128 - 4;
          if (cloneAgent.controller.state.x > lim) {
            cloneAgent.controller.state.x = lim;
            if (cloneAgent.controller.state.vx > 0) cloneAgent.controller.state.vx = 0;
          } else if (cloneAgent.controller.state.x < -lim) {
            cloneAgent.controller.state.x = -lim;
            if (cloneAgent.controller.state.vx < 0) cloneAgent.controller.state.vx = 0;
          }
        }
        if (cloneAgent.controller.state.y < topLim) {
          cloneAgent.controller.state.y = topLim;
          if (cloneAgent.controller.state.vy < 0) cloneAgent.controller.state.vy = 0;
        } else if (cloneAgent.controller.state.y > bottomLim) {
          cloneAgent.controller.state.y = bottomLim;
          if (cloneAgent.controller.state.vy > 0) cloneAgent.controller.state.vy = 0;
        }
        if (cloneOut.heroImpulseVx !== 0 || cloneOut.heroImpulseVy !== 0) {
          player.state.vx += cloneOut.heroImpulseVx;
          player.state.vy += cloneOut.heroImpulseVy;
          shakeTrauma = Math.min(1, shakeTrauma + cloneOut.shake);
          extraRings.push({
            x: player.state.x,
            y: player.state.y - 4,
            radius: 3,
            maxRadius: 22,
            alpha: 0.9,
            color: '#ff4252',
            lineWidth: 2,
          });
        }
        for (const c of cloneOut.commands) frameCommands.push(c);
        for (const cue of cloneOut.playerAudio) playPlayerCue(cue);
        for (const cue of cloneOut.powerAudio) playPowerCue(cue);
        cloneVfxList = cloneOut.vfx;
      }

      for (const c of playerOut.commands) frameCommands.push(c);
      for (const c of powerOut.commands) frameCommands.push(c);
      handleSandboxTools(frameCommands);

      for (const cue of playerOut.audioCues) playPlayerCue(cue);
      for (const cue of powerOut.audioCues) playPowerCue(cue);

      shakeTrauma = Math.min(1, shakeTrauma + (playerOut.shake + powerOut.shake) * 0.85);
      if (playerOut.hitstop > 0) hitstopTimer = Math.max(hitstopTimer, playerOut.hitstop);

      // Dispatch all mutation commands to SimWorker
      for (const cmd of frameCommands) {
        sim.send(cmd);
      }

      // Consume simulation events from worker
      const simEvents = sim.consumeEvents();
      for (const ev of simEvents) {
        if (ev.kind === 'explosion') {
          sound.playExplosion(ev.intensity);
          shakeTrauma = Math.min(1, shakeTrauma + ev.intensity * 0.45);
          extraRings.push({
            x: ev.x,
            y: ev.y,
            radius: 3,
            maxRadius: 20 + ev.intensity * 30,
            alpha: 0.9,
            color: '#ff9640',
            lineWidth: 2.5,
          });
          activeShockwaves.push({ x: ev.x, y: ev.y, radius: 48 + ev.intensity * 48 });
        } else if (ev.kind === 'lightning') {
          sound.playSonicBoom(0.45);
          shakeTrauma = Math.min(1, shakeTrauma + 0.18);
        }
      }

      // Step cellular physics at configured 30 or 60 Hz
      const simStepPeriod = 1 / settings.simulation.tickRate;
      simAccum += simDt;
      if (simAccum >= simStepPeriod) {
        // Only consume accumulated time when the worker actually accepted the tick,
        // otherwise simulation silently falls behind player input.
        if (
          sim.step(
            player.state.x,
            player.state.y,
            sandboxState.timeOfDay,
            sandboxState.weather
          )
        ) {
          simAccum = Math.min(simAccum - simStepPeriod, simStepPeriod);
        } else {
          // Worker still busy: cap backlog to one tick so recovery never bursts.
          simAccum = Math.min(simAccum, simStepPeriod);
        }
      }

      // Update sparse peaceful ecosystem (meditation calms & attracts nearby wildlife)
      ecoSyncAccum += simDt;
      if (ecoSyncAccum >= 0.45) {
        ecoSyncAccum = 0;
        ecosystem.syncActiveChunks(
          worldSeed,
          player.state.x,
          player.state.y,
          settings.simulation.chunkRadius,
          sim,
          settings.simulation.wildlifeDensity
        );
      }
      ecosystem.update(
        simDt,
        player.state.x,
        player.state.y,
        player.state.speed,
        player.state.powerOutput,
        sandboxState.timeOfDay,
        sim,
        activeShockwaves,
        player.state.meditating
      );
      activeShockwaves.length = 0;

      // Update procedural audio continuous layers
      let heatVisionActive = false;
      let beamCharging = 0;
      let beamFiring = false;
      let cryoActive = false;
      let windBreathActive = false;
      for (const v of powerOut.vfx) {
        if (v.kind === 'heat_vision') heatVisionActive = true;
        else if (v.kind === 'energy_charge') beamCharging = Math.max(beamCharging, v.charge);
        else if (v.kind === 'energy_beam') beamFiring = true;
        else if (v.kind === 'cryo_cone') cryoActive = true;
        else if (v.kind === 'wind_cone') windBreathActive = true;
      }

      const audioFrame: AudioFrameInput = {
        speed: player.state.speed,
        altitudeY: player.state.y,
        flying: player.state.flying,
        stage: player.state.evolutionStage,
        heatVisionActive,
        beamCharging,
        beamFiring,
        cryoActive,
        windBreathActive,
        auraActive: player.state.auraActive || player.state.meditating,
        weather: sandboxState.weather,
      };
      sound.update(audioFrame);
    }

    // Sync HUD Radial Wheel directly from PowerSystem (single source of truth)
    hud.syncWheel(powers.wheel.open && !uiPaused, powers.wheel.hoveredIndex, powers.activePower);

    // Update transient rings & particles
    for (let i = extraRings.length - 1; i >= 0; i--) {
      const r = extraRings[i];
      const maxR = r.maxRadius ?? 30;
      r.radius += (maxR - r.radius) * Math.min(1, simDt * 12) + simDt * 18;
      r.alpha -= simDt * 2.4;
      if (r.alpha <= 0.02) extraRings.splice(i, 1);
    }
    for (let i = extraParticles.length - 1; i >= 0; i--) {
      const p = extraParticles[i];
      p.x += (p.vx ?? 0) * simDt;
      p.y += (p.vy ?? 0) * simDt;
      p.vy = (p.vy ?? 0) + 180 * simDt;
      p.alpha -= simDt * 1.9;
      if (p.alpha <= 0.02) extraParticles.splice(i, 1);
    }

    // Smooth camera with subtle velocity lookahead + trauma shake
    const lookX = player.state.x + player.state.vx * 0.11;
    const lookY = player.state.y + player.state.vy * 0.08 - 6;
    const smooth = 1 - Math.pow(1 - Math.max(0.02, settings.graphics.cameraSmoothing), rawDt * 60);
    camX += (lookX - camX) * smooth;
    camY += (lookY - camY) * smooth;

    shakeTrauma = Math.max(0, shakeTrauma - rawDt * 2.2);
    const shakeMag = shakeTrauma * shakeTrauma * 12 * settings.graphics.screenShake;
    const shakeX = (Math.random() - 0.5) * 2 * shakeMag;
    const shakeY = (Math.random() - 0.5) * 2 * shakeMag;
    const renderCamX = camX + shakeX;
    const renderCamY = camY + shakeY;

    refractionShocks.length = 0;
    if (player.state.machConeActive || player.state.supersonic) {
      const speed = Math.hypot(player.state.vx, player.state.vy);
      refractionShocks.push({
        x: player.state.x,
        y: player.state.y,
        radius: 14 + Math.min(26, speed * 0.006),
        strength: Math.min(1, speed / 900),
      });
    }

    // Layer 1: WebGL2 terrain, sky, starfield, blackbody glow, bloom
    // WebGL2 gl_FragCoord is in physical pixels, so u_zoom includes viewDpr to match OverlayRenderer 1:1
    if (rendererGL.needsFullGridUpload()) {
      const restoredSnap = sim.getSnapshot();
      if (restoredSnap && sim.width > 0 && sim.height > 0) {
        rendererGL.uploadGrid(restoredSnap, sim.width, sim.height, {
          x: 0,
          y: 0,
          w: sim.width,
          h: sim.height,
        });
        rendererGL.markFullGridUploaded();
      }
    }
    rendererGL.render({
      cameraX: renderCamX,
      cameraY: renderCamY,
      zoom: zoom * viewDpr,
      originX: sim.originX,
      originY: sim.originY,
      gridW: sim.width || 1152,
      gridH: sim.height || 1152,
      timeOfDay: sandboxState.timeOfDay,
      timeSec: elapsedSec,
      bloom: settings.graphics.bloom,
      weather: sandboxState.weather,
    });

    // Convert ActiveVFX[] -> OverlayVFX for Hero and (if spawned) Blue-Scarf Clone
    const { overlayVfx, eyeDir } = convertActiveVfxToOverlay(powerOut.vfx, sim, extraRings, extraParticles);
    const afterimages = buildAfterimages(
      player.rig.afterimages,
      player.state.evolutionStage,
      settings.graphics.afterimages
    );

    const cloneSnap = cloneAgent.getSnapshot();
    let cloneOverlay: OverlayCloneState | null = null;
    if (cloneSnap.spawned) {
      const cs = cloneAgent.controller.state;
      const cloneConverted = convertActiveVfxToOverlay(cloneVfxList, sim, [], []);
      const showCloneAfter = settings.graphics.afterimages && cloneSnap.config.showAfterimages;
      cloneOverlay = {
        stance: cloneSnap.config.stance,
        vfx: cloneConverted.overlayVfx,
        actor: {
          x: cs.x,
          y: cs.y,
          vx: cs.vx,
          vy: cs.vy,
          speed: cs.speed,
          facing: cs.facing,
          flying: cs.flying,
          meditating: cs.meditating,
          stage: cs.evolutionStage,
          powerOutput: cs.powerOutput,
          cloudDensity: cs.cloudDensity,
          transformCharge: cs.transformCharge,
          transformBurstTimer: cs.transformBurstTimer,
          rig: poseToOverlayRig(cloneAgent.controller.rig.pose, cloneConverted.eyeDir),
          scarf: {
            nodes: cloneAgent.controller.scarf.nodes,
            widthBase: 2.0,
          },
          scarfColor: cloneSnap.config.scarfStyle,
          afterimages: buildAfterimages(
            cloneAgent.controller.rig.afterimages,
            cs.evolutionStage,
            showCloneAfter
          ),
          showAfterimages: showCloneAfter,
        },
      };
    }

    // Sandbox brush/inspector preview
    const sandboxPreview: OverlaySandboxPreview | null = sandboxDrawer.isOpen()
      ? {
          active: true,
          tool: sandboxState.tool,
          worldX: input.mouseWorldX,
          worldY: input.mouseWorldY,
          startX: dragStartWorldX,
          startY: dragStartWorldY,
          dragging: isDraggingShape,
          radius: sandboxState.brushRadius,
          shape: sandboxState.brushShape,
          color: MAT_COLOR_LOOKUP.get(sandboxState.material) ?? '#ffffff',
        }
      : null;

    const biome = getBiomeAt(worldSeed, Math.floor(player.state.x), Math.floor(player.state.y));

    // Layer 2: Crisp pixel-art protagonist, 16-node pixel red scarf, optional blue-scarf clone, VFX, pixel wildlife
    rendererOverlay.render({
      cameraX: renderCamX,
      cameraY: renderCamY,
      zoom,
      timeSec: elapsedSec,
      timeOfDay: sandboxState.timeOfDay,
      weather: sandboxState.weather,
      biome,
      sampleMat: (wx, wy) => sim.getMat(wx, wy),
      player: {
        x: player.state.x,
        y: player.state.y,
        vx: player.state.vx,
        vy: player.state.vy,
        speed: player.state.speed,
        facing: player.state.facing,
        flying: player.state.flying,
        meditating: player.state.meditating,
        stage: player.state.evolutionStage,
        powerOutput: player.state.powerOutput,
        cloudDensity: player.state.cloudDensity,
        transformCharge: player.state.transformCharge,
        transformBurstTimer: player.state.transformBurstTimer,
        rig: poseToOverlayRig(player.rig.pose, eyeDir),
        scarf: {
          nodes: player.scarf.nodes,
          widthBase: 2.0,
        },
        scarfColor: 'red',
        afterimages,
        showAfterimages: settings.graphics.afterimages,
      },
      clone: cloneOverlay,
      vfx: overlayVfx,
      wildlife: wildlifeToOverlay(ecosystem.getEntities()),
      sandbox: sandboxPreview,
    });

    // Cell inspector readout when Sandbox Inspector is active
    const inspectActive = sandboxDrawer.isOpen() && sandboxState.tool === 'inspect';
    const hoverInfo = sim.inspect(Math.floor(input.mouseWorldX), Math.floor(input.mouseWorldY));
    const inspectInfo = inspectActive ? hoverInfo : null;

    cloneMenu.update(cloneSnap);

    // Update unslopped HUD
    hud.update({
      powerOutput: player.state.powerOutput,
      stage: player.state.evolutionStage,
      mastery: player.state.mastery,
      activePower: powers.activePower,
      altitudeY: player.state.y,
      biome,
      fps: Math.round(fpsSmooth),
      activeChunks: sim.activeChunks,
      hudOpacity: settings.graphics.hudOpacity,
      inspectInfo,
      inspectScreenX: input.mouseScreenX,
      inspectScreenY: input.mouseScreenY,
      hoverInfo,
      bindings: input.getBindings(),
      warning: sim.getFatalError(),
      auraActive: player.state.auraActive,
      meditating: player.state.meditating,
      zoom: settings.graphics.zoom,
      cloneMenuOpen: cloneMenu.isOpen(),
      cloneSpawned: cloneSnap.spawned,
      cloneStance: cloneSnap.config.stance,
    });

    input.endFrame();
  };

  requestAnimationFrame(frame);

  // Dev-only debug handle for automated playtesting (stripped from production builds)
  if (import.meta.env.DEV) {
    (window as unknown as { __redScarfDev?: unknown }).__redScarfDev = {
      input,
      player,
      powers,
      sim,
      cloneAgent,
      sandboxDrawer,
      settingsModal,
      sandboxState,
      getSnapshot: () => ({
        x: player.state.x,
        y: player.state.y,
        vx: player.state.vx,
        vy: player.state.vy,
        grounded: player.state.grounded,
        flying: player.state.flying,
        meditating: player.state.meditating,
        stage: player.state.evolutionStage,
        powerOutput: player.state.powerOutput,
        activePower: powers.activePower,
        timeOfDay: sandboxState.timeOfDay,
        weather: sandboxState.weather,
        fps: Math.round(fpsSmooth),
        chunks: sim.activeChunks,
        openPanels: {
          sandbox: sandboxDrawer.isOpen(),
          settings: settingsModal.isOpen(),
          wheel: powers.wheel.open,
        },
      }),
    };
  }

  // Register offline PWA Service Worker on supported origins
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

bootstrap();

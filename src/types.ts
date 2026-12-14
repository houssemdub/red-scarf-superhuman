import type { Mat } from './sim/materials.ts';

export type EvolutionStage = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type PowerId =
  | 'flight'
  | 'heat_vision'
  | 'energy_beam'
  | 'telekinesis'
  | 'cryo_breath'
  | 'super_breath'
  | 'shockwave'
  | 'blink_dash'
  | 'gravity_well'
  | 'protective_aura'
  | 'lightning_strike'
  | 'earth_pillar'
  | 'solar_flare'
  | 'void_rift';

export interface PowerMeta {
  id: PowerId;
  name: string;
  shortName: string;
  color: string;
  triggerHint: string;
  description: string;
}

export const POWER_LIST: readonly PowerMeta[] = [
  { id: 'heat_vision', name: 'Heat Vision', shortName: 'Heat', color: '#ff3b2f', triggerHint: 'HOLD LMB', description: 'Dual eye thermal beams that warm, melt, or vaporize.' },
  { id: 'energy_beam', name: 'Charged Beam Wave', shortName: 'Beam', color: '#3bc8ff', triggerHint: 'HOLD & RELEASE LMB', description: 'Charge a kinetic-thermal sphere, release to carve mountains.' },
  { id: 'telekinesis', name: 'Telekinesis', shortName: 'TK', color: '#b47aff', triggerHint: 'HOLD LMB/RMB + E', description: 'Grip & hurl cells. Hold E to compress into a Meteor Core.' },
  { id: 'cryo_breath', name: 'Cryo Breath', shortName: 'Cryo', color: '#8ae8ff', triggerHint: 'HOLD LMB', description: 'Sub-zero freeze cone: ice bridges, obsidian, snow.' },
  { id: 'super_breath', name: 'Super Breath', shortName: 'Gust', color: '#dff5ff', triggerHint: 'HOLD LMB', description: 'Zero-heat hurricane wind stream that parts water & sand.' },
  { id: 'shockwave', name: 'Sonic Shockwave', shortName: 'Clap', color: '#ffd966', triggerHint: 'CLICK LMB / A', description: 'Radial pressure pulse that parts seas and shatters glass.' },
  { id: 'blink_dash', name: 'Blink Dash', shortName: 'Blink', color: '#ffffff', triggerHint: 'CLICK LMB', description: 'Instant teleport toward cursor with air-implosion snap.' },
  { id: 'gravity_well', name: 'Gravity Well', shortName: 'Gravity', color: '#7e5cff', triggerHint: 'HOLD LMB', description: 'Localized orbital singularity pulling loose matter.' },
  { id: 'protective_aura', name: 'Protective Aura', shortName: 'Aura', color: '#ffae33', triggerHint: 'CLICK LMB / F', description: 'Toggle repulsive forcefield: dry ocean pockets & earth boring.' },
  { id: 'flight', name: 'Supersonic Focus', shortName: 'Mach', color: '#e62e35', triggerHint: 'HOLD LMB / SHIFT', description: 'Boosts aerodynamic wake & Mach-cone flight burst.' },
  { id: 'lightning_strike', name: 'Sky Lightning', shortName: 'Bolt', color: '#63f5ff', triggerHint: 'CLICK / HOLD LMB', description: 'Calls down branching lightning bolts electrifying water & metal.' },
  { id: 'earth_pillar', name: 'Tectonic Pillar', shortName: 'Quake', color: '#c48f56', triggerHint: 'CLICK / HOLD LMB', description: 'Raises towering granite/sandstone monoliths straight from earth.' },
  { id: 'solar_flare', name: 'Solar Supernova', shortName: 'Solar', color: '#ff8a1f', triggerHint: 'HOLD & RELEASE LMB', description: 'Hurls a blazing miniature sun that melts rock & erupts on impact.' },
  { id: 'void_rift', name: 'Void Annihilation', shortName: 'Void', color: '#c76bff', triggerHint: 'HOLD LMB', description: 'Disintegrates even obsidian & bedrock cleanly into space dust.' },
];

export interface EvolutionStageMeta {
  stage: EvolutionStage;
  roman: string;
  name: string;
  auraColor: string;
  secondaryColor: string;
  speedMult: number;
  powerMult: number;
  unlockMastery: number;
}

export const EVOLUTION_STAGES: readonly EvolutionStageMeta[] = [
  { stage: 0, roman: 'BASE', name: 'Base Form', auraColor: '#d91e26', secondaryColor: '#ffffff', speedMult: 1.0, powerMult: 1.0, unlockMastery: 0 },
  { stage: 1, roman: 'I', name: 'Awakened Surge', auraColor: '#ffb733', secondaryColor: '#fff2a6', speedMult: 1.8, powerMult: 1.6, unlockMastery: 80 },
  { stage: 2, roman: 'II', name: 'Voltaic Tempest', auraColor: '#2ef2c9', secondaryColor: '#b8fff0', speedMult: 2.5, powerMult: 2.3, unlockMastery: 190 },
  { stage: 3, roman: 'III', name: 'Crimson Overdrive', auraColor: '#ff2436', secondaryColor: '#ffd4d8', speedMult: 3.3, powerMult: 3.1, unlockMastery: 340 },
  { stage: 4, roman: 'IV', name: 'Solar Corona', auraColor: '#ff8c1a', secondaryColor: '#ffe49e', speedMult: 4.2, powerMult: 4.0, unlockMastery: 540 },
  { stage: 5, roman: 'V', name: 'Void Eclipse', auraColor: '#a64dff', secondaryColor: '#e8c4ff', speedMult: 5.2, powerMult: 5.2, unlockMastery: 780 },
  { stage: 6, roman: 'VI', name: 'Ascended Luminescence', auraColor: '#d4f0ff', secondaryColor: '#66b8ff', speedMult: 6.5, powerMult: 6.8, unlockMastery: 1100 },
];

export type ControlPreset = 'zqsd' | 'wasd' | 'arrows';

export type ActionName =
  | 'up'
  | 'left'
  | 'down'
  | 'right'
  | 'jump'
  | 'sprint'
  | 'shockwave'
  | 'aura'
  | 'transformUp'
  | 'transformDown'
  | 'charge'
  | 'compress'
  | 'meditate'
  | 'radialWheel'
  | 'sandboxDrawer'
  | 'settings';

export type KeyBindings = Record<ActionName, string>;

export type WeatherType = 'clear' | 'rain' | 'snow' | 'storm';

export type SandboxToolType =
  | 'brush'
  | 'line'
  | 'rect_fill'
  | 'rect_hollow'
  | 'flood'
  | 'heat'
  | 'cool'
  | 'wind'
  | 'gravity_flip'
  | 'inspect';

export interface GameSettings {
  controls: {
    preset: ControlPreset;
    bindings: KeyBindings;
    mouseSensitivity: number;
    scrollThrottleStep: number;
  };
  graphics: {
    zoom: number;
    cameraSmoothing: number;
    screenShake: number; // 0..1
    bloom: boolean;
    afterimages: boolean;
    hudOpacity: number; // 0.2..1
  };
  simulation: {
    tickRate: 30 | 60;
    chunkRadius: 1 | 2 | 3 | 4; // 2 => 5x5, 3 => 7x7, 4 => 9x9 (physics runs on central 5x5)
    wildlifeDensity: number; // 0..1.5
    structuralCollapse: boolean;
    worldBorder: number; // half-width in cells, 0 = infinite
    sandboxUnlockForms: boolean;
  };
  audio: {
    master: number; // 0..1
    ambient: number; // 0..1
    sfx: number; // 0..1
    bassLimiter: boolean;
  };
}

export const DEFAULT_ZQSD_BINDINGS: KeyBindings = {
  up: 'KeyW', // physical W key = Z on AZERTY, handled cleanly via event.key OR code mapping in inputManager
  left: 'KeyA',
  down: 'KeyS',
  right: 'KeyD',
  jump: 'Space',
  sprint: 'ShiftLeft',
  shockwave: 'KeyQ',
  aura: 'KeyF',
  transformUp: 'KeyT',
  transformDown: 'KeyG',
  charge: 'KeyC',
  compress: 'KeyE',
  meditate: 'KeyM',
  radialWheel: 'Tab',
  sandboxDrawer: 'KeyB',
  settings: 'Escape',
};

// Note: InputManager matches Logical Key labels for ZQSD/WASD so AZERTY 'z'/'q'/'s'/'d' & 'a' work reliably across browsers!
export const PRESET_KEY_LABELS: Record<ControlPreset, KeyBindings> = {
  zqsd: {
    up: 'z',
    left: 'q',
    down: 's',
    right: 'd',
    jump: ' ',
    sprint: 'shift',
    shockwave: 'a',
    aura: 'f',
    transformUp: 't',
    transformDown: 'g',
    charge: 'c',
    compress: 'e',
    meditate: 'm',
    radialWheel: 'tab',
    sandboxDrawer: 'b',
    settings: 'escape',
  },
  wasd: {
    up: 'w',
    left: 'a',
    down: 's',
    right: 'd',
    jump: ' ',
    sprint: 'shift',
    shockwave: 'q',
    aura: 'f',
    transformUp: 't',
    transformDown: 'g',
    charge: 'c',
    compress: 'e',
    meditate: 'm',
    radialWheel: 'tab',
    sandboxDrawer: 'b',
    settings: 'escape',
  },
  arrows: {
    up: 'arrowup',
    left: 'arrowleft',
    down: 'arrowdown',
    right: 'arrowright',
    jump: ' ',
    sprint: 'shift',
    shockwave: 'q',
    aura: 'f',
    transformUp: 't',
    transformDown: 'g',
    charge: 'c',
    compress: 'e',
    meditate: 'm',
    radialWheel: 'tab',
    sandboxDrawer: 'b',
    settings: 'escape',
  },
};

export function createDefaultSettings(): GameSettings {
  return {
    controls: {
      preset: 'zqsd',
      bindings: { ...PRESET_KEY_LABELS.zqsd },
      mouseSensitivity: 1.0,
      scrollThrottleStep: 5,
    },
    graphics: {
      zoom: 2.6,
      cameraSmoothing: 0.14,
      screenShake: 0.85,
      bloom: true,
      afterimages: true,
      hudOpacity: 0.9,
    },
    simulation: {
      tickRate: 60,
      chunkRadius: 4,
      wildlifeDensity: 1.0,
      structuralCollapse: true,
      worldBorder: 6000,
      sandboxUnlockForms: true,
    },
    audio: {
      master: 0.7,
      ambient: 0.55,
      sfx: 0.8,
      bassLimiter: true,
    },
  };
}

// Worker command messages (Main -> SimWorker)
export type WorkerCommand =
  | { type: 'init'; seed: number; chunkRadius: 1 | 2 | 3 | 4; structuralCollapse: boolean; centerX: number; centerY: number }
  | { type: 'step'; centerX: number; centerY: number; timeOfDay: number; weather: WeatherType }
  | { type: 'return_buffer'; buffer: ArrayBuffer }
  | { type: 'set_settings'; chunkRadius: 1 | 2 | 3 | 4; structuralCollapse: boolean }
  | { type: 'reset_world'; seed: number; centerX: number; centerY: number }
  | { type: 'preload'; centerX: number; centerY: number }
  | { type: 'set_border'; halfWidthChunks: number }
  | { type: 'brush'; x: number; y: number; radius: number; mat: Mat; shape: 'circle' | 'square'; density: number }
  | { type: 'line'; x0: number; y0: number; x1: number; y1: number; radius: number; mat: Mat }
  | { type: 'rect'; x0: number; y0: number; x1: number; y1: number; mat: Mat; filled: boolean }
  | { type: 'flood'; x: number; y: number; mat: Mat; maxCells: number }
  | { type: 'thermal_brush'; x: number; y: number; radius: number; deltaTemp: number }
  | { type: 'wind_brush'; x: number; y: number; radius: number; vx: number; vy: number }
  | { type: 'gravity_flip'; x: number; y: number; radius: number; durationTicks: number }
  | { type: 'ray_heat'; x0: number; y0: number; x1: number; y1: number; power: number; stage: EvolutionStage }
  | { type: 'beam'; x0: number; y0: number; x1: number; y1: number; width: number; power: number; stage: EvolutionStage }
  | { type: 'cryo_cone'; x: number; y: number; dirX: number; dirY: number; range: number; spread: number; power: number }
  | { type: 'wind_cone'; x: number; y: number; dirX: number; dirY: number; range: number; spread: number; power: number }
  | { type: 'shockwave'; x: number; y: number; radius: number; power: number; heat: boolean; stage: EvolutionStage }
  | { type: 'aura'; x: number; y: number; radius: number; power: number; stage: EvolutionStage }
  | { type: 'wake'; x: number; y: number; vx: number; vy: number; radius: number; power: number }
  | { type: 'telekinesis_grip'; x: number; y: number; radius: number; targetX: number; targetY: number; compress: boolean; power: number; stage: EvolutionStage }
  | { type: 'telekinesis_release'; vx: number; vy: number; isMeteor: boolean; power: number }
  | { type: 'gravity_well'; x: number; y: number; radius: number; strength: number; release: boolean }
  | { type: 'pebble_lift'; x: number; y: number; radius: number; strength: number }
  | { type: 'lightning_bolt'; x0: number; y0: number; x1: number; y1: number; power: number; stage: EvolutionStage }
  | { type: 'earth_pillar'; x: number; y: number; width: number; height: number; power: number; stage: EvolutionStage }
  | { type: 'solar_flare'; x: number; y: number; vx: number; vy: number; radius: number; power: number; stage: EvolutionStage }
  | { type: 'void_rift'; x: number; y: number; radius: number; power: number; stage: EvolutionStage };

export interface SimEvent {
  kind: 'explosion' | 'splash' | 'shatter' | 'boil' | 'lightning';
  x: number;
  y: number;
  intensity: number;
}

export interface WorkerFrameMessage {
  type: 'frame';
  buffer: ArrayBuffer;
  originX: number; // world cell X of snapshot top-left
  originY: number; // world cell Y of snapshot top-left
  width: number;   // 384 (3x3) or 640 (5x5)
  height: number;
  tick: number;
  activeChunks: number;
  tkCount: number;
  tkX: number;
  tkY: number;
  tkCompressed: number; // 0..1 meteor compression progress
  events: SimEvent[];
}

export interface ChunkTileStatus {
  cx: number;
  cy: number;
  color: string;
}

export interface WorkerLoadProgressMessage {
  type: 'load_progress';
  centerCx: number;
  centerCy: number;
  radius: 1 | 2 | 3 | 4 | 5;
  loaded: number;
  total: number;
  tile: ChunkTileStatus;
  done: boolean;
}

export type WorkerToMainMessage = WorkerFrameMessage | WorkerLoadProgressMessage;

export interface CellInspectInfo {
  wx: number;
  wy: number;
  cx: number;
  cy: number;
  mat: Mat;
  tempC: number;
  solid: boolean;
}

export interface WorldGridView {
  readonly originX: number;
  readonly originY: number;
  readonly width: number;
  readonly height: number;
  getMat(wx: number, wy: number): number;
  getTempC(wx: number, wy: number): number;
  isSolid(wx: number, wy: number): boolean;
  isLiquid(wx: number, wy: number): boolean;
  inspect(wx: number, wy: number): CellInspectInfo | null;
}

export type BiomeId =
  | 'outer_space'
  | 'exosphere'
  | 'troposphere'
  | 'meadow'
  | 'forest'
  | 'canyon_desert'
  | 'alpine_glacier'
  | 'ocean'
  | 'caverns'
  | 'moss_grotto'
  | 'crystal_cathedral'
  | 'deep_core';

export const BIOME_LABELS: Record<BiomeId, string> = {
  outer_space: 'Outer Space (0G)',
  exosphere: 'Exosphere',
  troposphere: 'Sky & Clouds',
  meadow: 'Sunlit Meadow',
  forest: 'Ancient Forest',
  canyon_desert: 'Terraced Canyon',
  alpine_glacier: 'Alpine Peaks',
  ocean: 'Deep Ocean',
  caverns: 'Subterranean Caverns',
  moss_grotto: 'Glowing Moss Grotto',
  crystal_cathedral: 'Crystal Cathedral',
  deep_core: 'Planetary Core',
};

// Vertical altitude strata (world cell Y; negative = UP toward space, positive = DOWN toward core)
export const Y_SPACE = -1400;
export const Y_EXOSPHERE = -850;
export const Y_TROPOSPHERE = -350;
export const Y_SEA_LEVEL = 40;
export const Y_CAVES_START = 280;
export const Y_DEEP_CORE = 1600;

export function getGravityAtY(wy: number): number {
  if (wy >= Y_EXOSPHERE) return 1.0;
  if (wy <= Y_SPACE) return 0.0;
  return (wy - Y_SPACE) / (Y_EXOSPHERE - Y_SPACE);
}

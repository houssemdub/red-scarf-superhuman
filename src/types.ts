import type { Mat } from './sim/materials.ts';

export type EvolutionStage = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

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
  | 'void_rift'
  | 'implosion'
  | 'arc_chain'
  | 'thermal_inversion'
  | 'magma_surge'
  | 'hydro_jet'
  | 'nature_bloom'
  | 'acid_beam'
  | 'sandstorm'
  | 'meteor_call'
  | 'seismic_slam'
  | 'magneto_pulse'
  | 'phase_tunnel'
  | 'time_stasis'
  | 'portal_gate'
  | 'plasma_arc'
  | 'matter_transmute'
  | 'orbital_laser'
  | 'spirit_bomb'
  | 'destructo_disc'
  | 'final_flash'
  | 'instant_transmission'
  | 'hakai'
  | 'ultra_instinct'
  | 'galick_gun'
  | 'special_beam'
  | 'dragon_fist'
  | 'ki_blast_barrage'
  | 'solar_flare_blind'
  | 'evil_containment'
  | 'stardust_breaker'
  | 'black_kamehameha'
  | 'frieza_supernova';

export type PowerCategoryId =
  | 'elemental'
  | 'force'
  | 'cosmic'
  | 'alchemical'
  | 'utility'
  | 'temporal';

export interface PowerCategoryMeta {
  id: PowerCategoryId;
  label: string;
  color: string;
  fill: string;
  hotkey: string;
}

export const POWER_CATEGORIES: readonly PowerCategoryMeta[] = [
  { id: 'elemental', label: 'ELEMENTAL', color: '#4e9cff', fill: '#14233b', hotkey: '1' },
  { id: 'force', label: 'FORCE', color: '#ff8c2b', fill: '#331d0c', hotkey: '2' },
  { id: 'cosmic', label: 'COSMIC', color: '#e848b5', fill: '#321229', hotkey: '3' },
  { id: 'alchemical', label: 'ALCHEMICAL', color: '#45d66b', fill: '#102b18', hotkey: '4' },
  { id: 'utility', label: 'UTILITY', color: '#36d1dc', fill: '#0e292e', hotkey: '5' },
  { id: 'temporal', label: 'TEMPORAL', color: '#9b5cff', fill: '#211438', hotkey: '6' },
];

export interface PowerMeta {
  id: PowerId;
  name: string;
  shortName: string;
  category: PowerCategoryId;
  icon: string;
  color: string;
  triggerHint: string;
  description: string;
}

export const POWER_LIST: readonly PowerMeta[] = [
  // 1. ELEMENTAL
  { id: 'heat_vision', name: 'Heat Vision', shortName: 'Heat', category: 'elemental', icon: '🔥', color: '#ff3b2f', triggerHint: 'HOLD LMB', description: 'Dual eye thermal beams that warm, melt, or vaporize.' },
  { id: 'cryo_breath', name: 'Cryo Breath', shortName: 'Cryo', category: 'elemental', icon: '❄', color: '#8ae8ff', triggerHint: 'HOLD LMB', description: 'Sub-zero freeze cone: ice bridges, obsidian, snow.' },
  { id: 'hydro_jet', name: 'Hydro Jet', shortName: 'Hydro', category: 'elemental', icon: '💧', color: '#2ea8ff', triggerHint: 'HOLD LMB', description: 'Projects a high-velocity water jet to carve dirt & douse fires.' },
  { id: 'lightning_strike', name: 'Sky Lightning', shortName: 'Bolt', category: 'elemental', icon: '⚡', color: '#63f5ff', triggerHint: 'CLICK / HOLD LMB', description: 'Calls down branching lightning bolts electrifying water & metal.' },
  { id: 'solar_flare', name: 'Solar Supernova', shortName: 'Solar', category: 'elemental', icon: '☀', color: '#ff8a1f', triggerHint: 'HOLD & RELEASE LMB', description: 'Hurls a blazing miniature sun that melts rock & erupts on impact.' },
  { id: 'final_flash', name: 'Final Flash', shortName: 'Flash', category: 'elemental', icon: '💥', color: '#ffd93b', triggerHint: 'HOLD & RELEASE LMB', description: 'Gather golden ki lightning and unleash a blinding mega-beam.' },
  { id: 'special_beam', name: 'Special Beam Cannon', shortName: 'Makanko', category: 'elemental', icon: '🌀', color: '#d4ff4d', triggerHint: 'HOLD & RELEASE LMB', description: 'Piccolo drill beam: extreme-range piercing corkscrew laser.' },
  { id: 'ki_blast_barrage', name: 'Ki Blast Barrage', shortName: 'Barrage', category: 'elemental', icon: '✨', color: '#ffae33', triggerHint: 'HOLD LMB', description: 'Rapid-fire volley of explosive golden ki blasts.' },
  { id: 'black_kamehameha', name: 'Rosé Kamehameha', shortName: 'Rosé', category: 'elemental', icon: '🌹', color: '#ff3b9a', triggerHint: 'HOLD & RELEASE LMB', description: 'Goku Black dark-rose Super Saiyan Rosé energy wave.' },

  // 2. FORCE
  { id: 'energy_beam', name: 'Kamehameha Wave', shortName: 'Beam', category: 'force', icon: '☄', color: '#3bc8ff', triggerHint: 'HOLD & RELEASE LMB', description: 'Charge ki between both hands, release a colossal wave.' },
  { id: 'galick_gun', name: 'Galick Gun', shortName: 'Galick', category: 'force', icon: '🟣', color: '#b84dff', triggerHint: 'HOLD & RELEASE LMB', description: 'Vegeta signature violet-plasma earth-shattering beam.' },
  { id: 'dragon_fist', name: 'Dragon Fist', shortName: 'Dragon', category: 'force', icon: '🐉', color: '#ffb82e', triggerHint: 'HOLD LMB', description: 'Surge forward wrapped in a golden dragon that smashes terrain.' },
  { id: 'destructo_disc', name: 'Destructo Disc', shortName: 'Disc', category: 'force', icon: '📀', color: '#ffe34d', triggerHint: 'CLICK / HOLD LMB', description: 'Hurl razor-sharp spinning ki discs that slice straight through rock.' },
  { id: 'telekinesis', name: 'Telekinesis', shortName: 'TK', category: 'force', icon: '🔮', color: '#b47aff', triggerHint: 'HOLD LMB/RMB + E', description: 'Grip & hurl cells. Hold E to compress into a Meteor Core.' },
  { id: 'shockwave', name: 'Sonic Shockwave', shortName: 'Clap', category: 'force', icon: '💢', color: '#ffd966', triggerHint: 'CLICK LMB / A', description: 'Radial pressure pulse that parts seas and shatters glass.' },
  { id: 'seismic_slam', name: 'Seismic Slam', shortName: 'Slam', category: 'force', icon: '🌋', color: '#b5834d', triggerHint: 'CLICK LMB', description: 'Dives downward and unleashes a tectonic shockwave on impact.' },
  { id: 'magneto_pulse', name: 'Magneto Pulse', shortName: 'Magnet', category: 'force', icon: '🧲', color: '#70a1ff', triggerHint: 'HOLD LMB', description: 'Pulls metallic matter and sparks into a crackling vortex.' },
  { id: 'gravity_well', name: 'Gravity Well', shortName: 'Gravity', category: 'force', icon: '🌀', color: '#7e5cff', triggerHint: 'HOLD LMB', description: 'Localized orbital singularity pulling loose matter.' },

  // 3. COSMIC
  { id: 'frieza_supernova', name: 'Death Supernova', shortName: 'Frieza', category: 'cosmic', icon: '🌋', color: '#ff4518', triggerHint: 'HOLD & RELEASE LMB', description: 'Frieza Death Ball: scales wildly with power level & transformation.' },
  { id: 'hakai', name: 'Hakai (Destruction)', shortName: 'Hakai', category: 'cosmic', icon: '💀', color: '#9b30ff', triggerHint: 'HOLD LMB', description: 'God of Destruction erasure: annihilates any matter to nothing.' },
  { id: 'spirit_bomb', name: 'Spirit Bomb', shortName: 'Genki', category: 'cosmic', icon: '🌐', color: '#6de8ff', triggerHint: 'HOLD & RELEASE LMB', description: 'Gather world energy overhead into a colossal sky-blue sphere.' },
  { id: 'stardust_breaker', name: 'Stardust Breaker', shortName: 'Gogeta', category: 'cosmic', icon: '💎', color: '#ff7af5', triggerHint: 'CLICK / HOLD LMB', description: 'Gogeta prismatic soul-punisher orb bursting in rainbow shockwaves.' },
  { id: 'void_rift', name: 'Void Annihilation', shortName: 'Void', category: 'cosmic', icon: '🕳', color: '#c76bff', triggerHint: 'HOLD LMB', description: 'Disintegrates even obsidian & bedrock cleanly into space dust.' },
  { id: 'meteor_call', name: 'Meteor Call', shortName: 'Meteor', category: 'cosmic', icon: '☄', color: '#ff6f3c', triggerHint: 'CLICK / HOLD LMB', description: 'Summons blazing asteroid meteors streaking from the upper sky.' },
  { id: 'orbital_laser', name: 'Orbital Laser', shortName: 'Orbital', category: 'cosmic', icon: '🛰', color: '#ff2b55', triggerHint: 'HOLD LMB', description: 'Calls down a vertical heat beam from space to bore deep shafts.' },
  { id: 'plasma_arc', name: 'Plasma Arc', shortName: 'Plasma', category: 'cosmic', icon: '✨', color: '#45f7ff', triggerHint: 'HOLD LMB', description: 'Sustained superheated plasma arc chaining lightning & fire.' },
  { id: 'portal_gate', name: 'Portal Gate', shortName: 'Portal', category: 'cosmic', icon: '⭕', color: '#38e8ff', triggerHint: 'LMB / RMB', description: 'Places linked Blue (LMB) & Red (RMB) teleportation portals.' },

  // 4. ALCHEMICAL
  { id: 'evil_containment', name: 'Mafuba Containment', shortName: 'Mafuba', category: 'alchemical', icon: '🏺', color: '#42f59b', triggerHint: 'HOLD LMB', description: 'Swirling emerald sealing vortex pulling loose cells inward.' },
  { id: 'matter_transmute', name: 'Matter Transmute', shortName: 'Alchemy', category: 'alchemical', icon: '⚗', color: '#f2c335', triggerHint: 'HOLD LMB', description: 'Transmutes terrain into gleaming gold and quartz crystal.' },
  { id: 'acid_beam', name: 'Corrosive Beam', shortName: 'Acid', category: 'alchemical', icon: '🧪', color: '#a8ff2e', triggerHint: 'HOLD LMB', description: 'Dissolves stone and metals into smoke and gravel.' },
  { id: 'nature_bloom', name: 'Nature Bloom', shortName: 'Bloom', category: 'alchemical', icon: '🌼', color: '#4cd964', triggerHint: 'HOLD LMB', description: 'Scatters seeds, grass, wildflowers & vines across bare earth.' },
  { id: 'magma_surge', name: 'Magma Surge', shortName: 'Magma', category: 'alchemical', icon: '🌋', color: '#ff5e1a', triggerHint: 'HOLD LMB', description: 'Fires a pressurized stream of molten magma that melts rock.' },

  // 5. UTILITY
  { id: 'solar_flare_blind', name: 'Taiyōken Flash', shortName: 'Taiyoken', category: 'utility', icon: '🔆', color: '#fffbe0', triggerHint: 'CLICK LMB', description: 'Blinding radial solar flash that disperses smoke, clouds & gases.' },
  { id: 'super_breath', name: 'Super Breath', shortName: 'Gust', category: 'utility', icon: '💨', color: '#dff5ff', triggerHint: 'HOLD LMB', description: 'Zero-heat hurricane wind stream that parts water & sand.' },
  { id: 'earth_pillar', name: 'Tectonic Pillar', shortName: 'Quake', category: 'utility', icon: '🪨', color: '#c48f56', triggerHint: 'CLICK / HOLD LMB', description: 'Raises towering granite/sandstone monoliths straight from earth.' },
  { id: 'sandstorm', name: 'Sandstorm Vortex', shortName: 'Storm', category: 'utility', icon: '🌪', color: '#e6c26e', triggerHint: 'HOLD LMB', description: 'Conjures a swirling cyclone of sand and space dust.' },
  { id: 'flight', name: 'Supersonic Focus', shortName: 'Mach', category: 'utility', icon: '🚀', color: '#e62e35', triggerHint: 'HOLD LMB / SHIFT', description: 'Boosts aerodynamic wake & Mach-cone flight burst.' },
  { id: 'protective_aura', name: 'Protective Aura', shortName: 'Aura', category: 'utility', icon: '🛡', color: '#ffae33', triggerHint: 'CLICK LMB / F', description: 'Toggle repulsive forcefield: dry ocean pockets & earth boring.' },

  // 6. TEMPORAL
  { id: 'ultra_instinct', name: 'Ultra Instinct', shortName: 'UI', category: 'temporal', icon: '银', color: '#d8f3ff', triggerHint: 'HOLD LMB', description: 'Silver-aura autonomous dodge rush leaving luminous afterimages.' },
  { id: 'time_stasis', name: 'Time Stasis', shortName: 'Stasis', category: 'temporal', icon: '⏱', color: '#d4b8ff', triggerHint: 'HOLD LMB', description: 'Suspends falling matter and fluids in a zero-G stasis bubble.' },
  { id: 'instant_transmission', name: 'Instant Trans.', shortName: 'Shunkan', category: 'temporal', icon: '✌', color: '#8ef0ff', triggerHint: 'CLICK LMB', description: 'Two-finger ki teleport directly to cursor with shockwave.' },
  { id: 'blink_dash', name: 'Blink Dash', shortName: 'Blink', category: 'temporal', icon: '⚡', color: '#ffffff', triggerHint: 'CLICK LMB', description: 'Instant teleport toward cursor with air-implosion snap.' },
  { id: 'phase_tunnel', name: 'Phase Tunneling', shortName: 'Phase', category: 'temporal', icon: '👻', color: '#9cf5ff', triggerHint: 'HOLD LMB', description: 'Phase directly through solid rock without carving it.' },
  { id: 'implosion', name: 'Implosion Singularity', shortName: 'Implode', category: 'cosmic', icon: '◉', color: '#b96bff', triggerHint: 'HOLD & RELEASE LMB', description: 'Drags matter into a collapsing core, then detonates it outward.' },
  { id: 'arc_chain', name: 'Arc Chain', shortName: 'Chain', category: 'elemental', icon: '⚡', color: '#7df9ff', triggerHint: 'HOLD LMB', description: 'Lightning that leaps between conductors, chaining through metal and water.' },
  { id: 'thermal_inversion', name: 'Thermal Inversion', shortName: 'Invert', category: 'temporal', icon: '⇅', color: '#9be7ff', triggerHint: 'HOLD LMB', description: 'Inverts local heat: magma freezes while ice and water flash-boil.' },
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
  { stage: 7, roman: 'VII', name: 'Tempest Sovereign', auraColor: '#1cd4ff', secondaryColor: '#fff48f', speedMult: 7.5, powerMult: 8.5, unlockMastery: 1450 },
  { stage: 8, roman: 'VIII', name: 'Chronos Fracture', auraColor: '#5e7bff', secondaryColor: '#80ffe8', speedMult: 8.8, powerMult: 10.6, unlockMastery: 1850 },
  { stage: 9, roman: 'IX', name: 'Abyssal Nova', auraColor: '#ff1f7a', secondaryColor: '#ffb8f0', speedMult: 10.2, powerMult: 13.0, unlockMastery: 2300 },
  { stage: 10, roman: 'X', name: 'Scarlet Zenith', auraColor: '#ff1439', secondaryColor: '#fff5d6', speedMult: 12.2, powerMult: 16.5, unlockMastery: 2800 },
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
    /** Heat-haze and Mach shockwave screen-space distortion. Off = crisp 1:1 pixels. */
    refraction: boolean;
    hudOpacity: number; // 0.2..1
  };
  simulation: {
    tickRate: 30 | 60;
    chunkRadius: 1 | 2 | 3 | 4 | 5; // 2 => 5x5, 3 => 7x7, 4 => 9x9, 5 => 11x11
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
      refraction: true,
      hudOpacity: 0.9,
    },
    simulation: {
      tickRate: 60,
      chunkRadius: 5,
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
  | { type: 'init'; seed: number; chunkRadius: 1 | 2 | 3 | 4 | 5; structuralCollapse: boolean; centerX: number; centerY: number }
  | { type: 'step'; centerX: number; centerY: number; timeOfDay: number; weather: WeatherType }
  | { type: 'return_buffer'; buffer: ArrayBuffer }
  | { type: 'set_settings'; chunkRadius: 1 | 2 | 3 | 4 | 5; structuralCollapse: boolean }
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
  | { type: 'void_rift'; x: number; y: number; radius: number; power: number; stage: EvolutionStage }
  | { type: 'thermal_inversion'; x: number; y: number; radius: number; power: number; stage: EvolutionStage };

export interface SimEvent {
  kind: 'explosion' | 'splash' | 'shatter' | 'boil' | 'lightning';
  x: number;
  y: number;
  intensity: number;
}

export interface WorkerFrameMessage {
  type: 'frame';
  /**
   * Tightly packed RGBA8 pixels for the dirty rectangle only, or null when nothing
   * changed this tick. The main thread blits it into its persistent snapshot.
   */
  buffer: ArrayBuffer | null;
  originX: number; // world cell X of snapshot top-left
  originY: number; // world cell Y of snapshot top-left
  width: number;   // 384 (3x3) or 640 (5x5)
  height: number;
  /** Sub-rectangle of the snapshot refreshed by `buffer`; the rest is unchanged. */
  dirtyX: number;
  dirtyY: number;
  dirtyW: number;
  dirtyH: number;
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
  tiles?: ChunkTileStatus[];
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

// Sandboxels-derived material matrix & reaction rules for Red Scarf: Superhuman
// Flat typed lookup tables for zero-allocation 60 FPS cellular simulation.

export const enum Mat {
  AIR = 0,
  // Earth & Rock
  TOPSOIL = 1,
  GRASS = 2,
  MUD = 3,
  WET_SAND = 4,
  SAND = 5,
  SANDSTONE = 6,
  GRAVEL = 7,
  GRANITE = 8,
  BASALT = 9,
  OBSIDIAN = 10,
  GLASS = 11,
  MOLTEN_GLASS = 12,
  BEDROCK = 13,
  // Fluids & Gases
  WATER = 14,
  ICE = 15,
  SNOW = 16,
  STEAM = 17,
  CLOUD = 18,
  MAGMA = 19,
  OIL = 20,
  NATURAL_GAS = 21,
  SMOKE = 22,
  FIRE = 23,
  SPARK = 24,
  // Flora & Organic
  HARDWOOD = 25,
  SOFTWOOD = 26,
  LEAVES = 27,
  VINE = 28,
  WILDFLOWER = 29,
  GLOWING_MOSS = 30,
  SEED = 31,
  ASH = 32,
  KELP = 33,
  // Minerals & Space
  IRON = 34,
  MOLTEN_IRON = 35,
  GOLD = 36,
  MOLTEN_GOLD = 37,
  COPPER = 38,
  MOLTEN_COPPER = 39,
  QUARTZ = 40,
  ASTEROID = 41,
  COMET_ICE = 42,
  SPACE_DUST = 43,
  // Camp & Cozy Structures
  TENT_CLOTH = 44,
  EMBER = 45,
  // Advanced Simulant Matter (Phase 5 expansion)
  BRINE = 46,
  SALT = 47,
  LUMEN_CRYSTAL = 48,
  TORCH = 49,
  WALL_STONE = 50,
  WALL_WOOD = 51,
  CHERRY_LEAVES = 52,
  AUTUMN_LEAVES = 53,
}

export const MAT_COUNT = 54;

export const enum StateKind {
  EMPTY = 0,
  SOLID = 1,
  POWDER = 2,
  LIQUID = 3,
  GAS = 4,
  ENERGY = 5,
}

export type MaterialCategory = 'earth' | 'fluid' | 'flora' | 'mineral' | 'special';

export interface MaterialDef {
  id: Mat;
  name: string;
  category: MaterialCategory;
  state: StateKind;
  color: string;
  /** High-contrast silhouette darkening factor for GPU shader (0 = vivid/luminous, 1 = deep silhouette earth) */
  silhouette: number;
  /** 0..1 emissive intensity for WebGL2 bloom */
  emissive: number;
  density: number; // kg/m^3 approx (Sandboxels scale)
  hardness: number; // 0..1 blast resistance
  conductivity: number; // 0..1 thermal transfer rate
  electric: number; // 0..1 electrical conductivity (Sandboxels conduct)
  tempHigh: number; // °C phase change upper threshold (9999 = none)
  stateHigh: Mat;
  tempLow: number; // °C phase change lower threshold (-9999 = none)
  stateLow: Mat;
  breakInto: Mat;
  /** Max unsupported horizontal span before structural collapse (0 = non-structural / indestructible) */
  maxSpan: number;
  flammable: number; // 0..1 chance to ignite from heat/fire
  defaultTemp: number;
  viscosity: number; // 1 = fast liquid (water), higher = slower (magma/oil)
  /**
   * Volumetric heat capacity, relative to water = 1. Higher values resist temperature
   * change, so dense metals and deep rock act as heat sinks against magma and plasma.
   * Defaults to `clamp(density / 1000, 0.25, 10)`.
   */
  heatCapacity?: number;
}

export interface ReactionRule {
  outA: Mat;
  outB: Mat; // 255 = keep unchanged
  chance: number; // 0..1 per contact
  tempDelta?: number;
  explodeRadius?: number;
}

export const KEEP_MAT = 255 as Mat;

const DEFS: MaterialDef[] = [
  { id: Mat.AIR, name: 'Air', category: 'special', state: StateKind.EMPTY, color: '#000000', silhouette: 0, emissive: 0, density: 1.2, hardness: 0, conductivity: 0.04, electric: 0, tempHigh: 9999, stateHigh: Mat.AIR, tempLow: -9999, stateLow: Mat.AIR, breakInto: Mat.AIR, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },

  // Earth & Rock
  { id: Mat.TOPSOIL, name: 'Topsoil', category: 'earth', state: StateKind.SOLID, color: '#2b2016', silhouette: 0.4, emissive: 0, density: 1220, hardness: 0.25, conductivity: 0.15, electric: 0, tempHigh: 1200, stateHigh: Mat.MAGMA, tempLow: -9999, stateLow: Mat.TOPSOIL, breakInto: Mat.GRAVEL, maxSpan: 2, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.GRASS, name: 'Grass', category: 'earth', state: StateKind.SOLID, color: '#244a22', silhouette: 0.15, emissive: 0, density: 1180, hardness: 0.2, conductivity: 0.14, electric: 0, tempHigh: 280, stateHigh: Mat.ASH, tempLow: -9999, stateLow: Mat.GRASS, breakInto: Mat.TOPSOIL, maxSpan: 2, flammable: 0.25, defaultTemp: 20, viscosity: 1 },
  { id: Mat.MUD, name: 'Mud', category: 'earth', state: StateKind.POWDER, color: '#382618', silhouette: 0.35, emissive: 0, density: 1730, hardness: 0.1, conductivity: 0.25, electric: 0.1, tempHigh: 140, stateHigh: Mat.TOPSOIL, tempLow: -9999, stateLow: Mat.MUD, breakInto: Mat.MUD, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.WET_SAND, name: 'Wet Sand', category: 'earth', state: StateKind.POWDER, color: '#9c864b', silhouette: 0.35, emissive: 0, density: 1900, hardness: 0.15, conductivity: 0.25, electric: 0.08, tempHigh: 110, stateHigh: Mat.SAND, tempLow: -9999, stateLow: Mat.WET_SAND, breakInto: Mat.SAND, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.SAND, name: 'Sand', category: 'earth', state: StateKind.POWDER, color: '#d9c372', silhouette: 0.2, emissive: 0, density: 1602, hardness: 0.15, conductivity: 0.18, electric: 0, tempHigh: 1650, stateHigh: Mat.MOLTEN_GLASS, tempLow: -9999, stateLow: Mat.SAND, breakInto: Mat.SAND, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.SANDSTONE, name: 'Sandstone', category: 'earth', state: StateKind.SOLID, color: '#8f6942', silhouette: 0.25, emissive: 0, density: 2200, hardness: 0.5, conductivity: 0.22, electric: 0, tempHigh: 1550, stateHigh: Mat.MAGMA, tempLow: -9999, stateLow: Mat.SANDSTONE, breakInto: Mat.SAND, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.GRAVEL, name: 'Gravel', category: 'earth', state: StateKind.POWDER, color: '#45454a', silhouette: 0.35, emissive: 0, density: 1680, hardness: 0.3, conductivity: 0.2, electric: 0, tempHigh: 1250, stateHigh: Mat.MAGMA, tempLow: -9999, stateLow: Mat.GRAVEL, breakInto: Mat.SAND, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.GRANITE, name: 'Granite', category: 'earth', state: StateKind.SOLID, color: '#24252d', silhouette: 0.55, emissive: 0, density: 2690, hardness: 0.72, conductivity: 0.3, electric: 0, tempHigh: 1260, stateHigh: Mat.MAGMA, tempLow: -9999, stateLow: Mat.GRANITE, breakInto: Mat.GRAVEL, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.BASALT, name: 'Basalt', category: 'earth', state: StateKind.SOLID, color: '#1a1b22', silhouette: 0.6, emissive: 0, density: 2900, hardness: 0.78, conductivity: 0.32, electric: 0, tempHigh: 1200, stateHigh: Mat.MAGMA, tempLow: -9999, stateLow: Mat.BASALT, breakInto: Mat.GRAVEL, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.OBSIDIAN, name: 'Obsidian', category: 'earth', state: StateKind.SOLID, color: '#1f152e', silhouette: 0.7, emissive: 0.05, density: 2600, hardness: 0.88, conductivity: 0.28, electric: 0, tempHigh: 1400, stateHigh: Mat.MAGMA, tempLow: -9999, stateLow: Mat.OBSIDIAN, breakInto: Mat.GRAVEL, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.GLASS, name: 'Glass', category: 'earth', state: StateKind.SOLID, color: '#9ee8ff', silhouette: 0.0, emissive: 0.08, density: 2500, hardness: 0.22, conductivity: 0.22, electric: 0, tempHigh: 1500, stateHigh: Mat.MOLTEN_GLASS, tempLow: -9999, stateLow: Mat.GLASS, breakInto: Mat.SAND, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.MOLTEN_GLASS, name: 'Molten Glass', category: 'fluid', state: StateKind.LIQUID, color: '#ff9442', silhouette: 0.0, emissive: 0.75, density: 2400, hardness: 0.1, conductivity: 0.35, electric: 0, tempHigh: 9999, stateHigh: Mat.MOLTEN_GLASS, tempLow: 900, stateLow: Mat.GLASS, breakInto: Mat.MOLTEN_GLASS, maxSpan: 0, flammable: 0, defaultTemp: 1700, viscosity: 5 },
  { id: Mat.BEDROCK, name: 'Bedrock', category: 'earth', state: StateKind.SOLID, color: '#0d0d12', silhouette: 1.0, emissive: 0, density: 9999, hardness: 0.99, conductivity: 0.1, electric: 0, tempHigh: 9999, stateHigh: Mat.BEDROCK, tempLow: -9999, stateLow: Mat.BEDROCK, breakInto: Mat.OBSIDIAN, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },

  // Fluids & Gases
  { id: Mat.WATER, name: 'Water', category: 'fluid', state: StateKind.LIQUID, color: '#2b82f6', silhouette: 0.0, emissive: 0.05, density: 1000, hardness: 0, conductivity: 0.45, electric: 0.65, tempHigh: 100, stateHigh: Mat.STEAM, tempLow: -8, stateLow: Mat.ICE, breakInto: Mat.WATER, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.ICE, name: 'Ice', category: 'fluid', state: StateKind.SOLID, color: '#a5e8ff', silhouette: 0.0, emissive: 0.04, density: 917, hardness: 0.35, conductivity: 0.14, electric: 0, tempHigh: 0, stateHigh: Mat.WATER, tempLow: -9999, stateLow: Mat.ICE, breakInto: Mat.SNOW, maxSpan: 0, flammable: 0, defaultTemp: -15, viscosity: 1 },
  { id: Mat.SNOW, name: 'Snow', category: 'fluid', state: StateKind.POWDER, color: '#eaf7ff', silhouette: 0.0, emissive: 0.08, density: 400, hardness: 0.05, conductivity: 0.15, electric: 0, tempHigh: 1, stateHigh: Mat.WATER, tempLow: -9999, stateLow: Mat.SNOW, breakInto: Mat.SNOW, maxSpan: 0, flammable: 0, defaultTemp: -8, viscosity: 1 },
  { id: Mat.STEAM, name: 'Steam', category: 'fluid', state: StateKind.GAS, color: '#d8e9f5', silhouette: 0.0, emissive: 0.06, density: 0.6, hardness: 0, conductivity: 0.12, electric: 0, tempHigh: 9999, stateHigh: Mat.STEAM, tempLow: 65, stateLow: Mat.CLOUD, breakInto: Mat.AIR, maxSpan: 0, flammable: 0, defaultTemp: 115, viscosity: 1 },
  { id: Mat.CLOUD, name: 'Cloud', category: 'fluid', state: StateKind.GAS, color: '#eef4fa', silhouette: 0.0, emissive: 0.12, density: 0.85, hardness: 0, conductivity: 0.08, electric: 0.15, tempHigh: 105, stateHigh: Mat.STEAM, tempLow: -9999, stateLow: Mat.CLOUD, breakInto: Mat.AIR, maxSpan: 0, flammable: 0, defaultTemp: 10, viscosity: 2 },
  { id: Mat.MAGMA, name: 'Magma', category: 'fluid', state: StateKind.LIQUID, color: '#ff4d12', silhouette: 0.0, emissive: 0.95, density: 2725, hardness: 0.2, conductivity: 0.55, electric: 0, tempHigh: 9999, stateHigh: Mat.MAGMA, tempLow: 700, stateLow: Mat.BASALT, breakInto: Mat.MAGMA, maxSpan: 0, flammable: 0, defaultTemp: 1350, viscosity: 3 },
  { id: Mat.OIL, name: 'Oil', category: 'fluid', state: StateKind.LIQUID, color: '#2b241c', silhouette: 0.4, emissive: 0, density: 820, hardness: 0, conductivity: 0.16, electric: 0, tempHigh: 260, stateHigh: Mat.FIRE, tempLow: -40, stateLow: Mat.OIL, breakInto: Mat.OIL, maxSpan: 0, flammable: 0.85, defaultTemp: 20, viscosity: 2 },
  { id: Mat.NATURAL_GAS, name: 'Natural Gas', category: 'fluid', state: StateKind.GAS, color: '#7ea86e', silhouette: 0.0, emissive: 0.05, density: 0.72, hardness: 0, conductivity: 0.1, electric: 0, tempHigh: 320, stateHigh: Mat.FIRE, tempLow: -162, stateLow: Mat.OIL, breakInto: Mat.AIR, maxSpan: 0, flammable: 0.95, defaultTemp: 20, viscosity: 1 },
  { id: Mat.SMOKE, name: 'Smoke', category: 'fluid', state: StateKind.GAS, color: '#4c515c', silhouette: 0.1, emissive: 0, density: 0.9, hardness: 0, conductivity: 0.06, electric: 0, tempHigh: 9999, stateHigh: Mat.SMOKE, tempLow: -9999, stateLow: Mat.SMOKE, breakInto: Mat.AIR, maxSpan: 0, flammable: 0, defaultTemp: 80, viscosity: 1 },
  { id: Mat.FIRE, name: 'Fire', category: 'special', state: StateKind.ENERGY, color: '#ff7b1c', silhouette: 0.0, emissive: 1.0, density: 0.3, hardness: 0, conductivity: 0.7, electric: 0, tempHigh: 9999, stateHigh: Mat.FIRE, tempLow: 80, stateLow: Mat.SMOKE, breakInto: Mat.AIR, maxSpan: 0, flammable: 0, defaultTemp: 700, viscosity: 1 },
  { id: Mat.SPARK, name: 'Spark', category: 'special', state: StateKind.ENERGY, color: '#8ef0ff', silhouette: 0.0, emissive: 1.0, density: 0.2, hardness: 0, conductivity: 0.6, electric: 1.0, tempHigh: 9999, stateHigh: Mat.SPARK, tempLow: -9999, stateLow: Mat.SPARK, breakInto: Mat.AIR, maxSpan: 0, flammable: 0, defaultTemp: 900, viscosity: 1 },

  // Flora & Organic
  { id: Mat.HARDWOOD, name: 'Hardwood', category: 'flora', state: StateKind.SOLID, color: '#472c1b', silhouette: 0.72, emissive: 0, density: 750, hardness: 0.45, conductivity: 0.1, electric: 0, tempHigh: 340, stateHigh: Mat.FIRE, tempLow: -9999, stateLow: Mat.HARDWOOD, breakInto: Mat.ASH, maxSpan: 0, flammable: 0.35, defaultTemp: 20, viscosity: 1 },
  { id: Mat.SOFTWOOD, name: 'Softwood', category: 'flora', state: StateKind.SOLID, color: '#785032', silhouette: 0.55, emissive: 0, density: 520, hardness: 0.3, conductivity: 0.1, electric: 0, tempHigh: 290, stateHigh: Mat.FIRE, tempLow: -9999, stateLow: Mat.SOFTWOOD, breakInto: Mat.ASH, maxSpan: 0, flammable: 0.55, defaultTemp: 20, viscosity: 1 },
  { id: Mat.LEAVES, name: 'Leaves', category: 'flora', state: StateKind.SOLID, color: '#2b6b33', silhouette: 0.45, emissive: 0, density: 300, hardness: 0.05, conductivity: 0.1, electric: 0, tempHigh: 220, stateHigh: Mat.FIRE, tempLow: -9999, stateLow: Mat.LEAVES, breakInto: Mat.AIR, maxSpan: 0, flammable: 0.7, defaultTemp: 20, viscosity: 1 },
  { id: Mat.VINE, name: 'Vine', category: 'flora', state: StateKind.SOLID, color: '#21592b', silhouette: 0.45, emissive: 0, density: 280, hardness: 0.05, conductivity: 0.1, electric: 0, tempHigh: 210, stateHigh: Mat.FIRE, tempLow: -9999, stateLow: Mat.VINE, breakInto: Mat.AIR, maxSpan: 0, flammable: 0.75, defaultTemp: 20, viscosity: 1 },
  { id: Mat.WILDFLOWER, name: 'Wildflower', category: 'flora', state: StateKind.SOLID, color: '#e85b81', silhouette: 0.0, emissive: 0.12, density: 220, hardness: 0.02, conductivity: 0.1, electric: 0, tempHigh: 190, stateHigh: Mat.ASH, tempLow: -9999, stateLow: Mat.WILDFLOWER, breakInto: Mat.AIR, maxSpan: 0, flammable: 0.8, defaultTemp: 20, viscosity: 1 },
  { id: Mat.GLOWING_MOSS, name: 'Glowing Moss', category: 'flora', state: StateKind.SOLID, color: '#39ff9c', silhouette: 0.0, emissive: 0.85, density: 320, hardness: 0.08, conductivity: 0.12, electric: 0, tempHigh: 240, stateHigh: Mat.ASH, tempLow: -9999, stateLow: Mat.GLOWING_MOSS, breakInto: Mat.AIR, maxSpan: 0, flammable: 0.3, defaultTemp: 18, viscosity: 1 },
  { id: Mat.SEED, name: 'Seed', category: 'flora', state: StateKind.POWDER, color: '#c4b15e', silhouette: 0.1, emissive: 0, density: 950, hardness: 0.05, conductivity: 0.1, electric: 0, tempHigh: 220, stateHigh: Mat.ASH, tempLow: -9999, stateLow: Mat.SEED, breakInto: Mat.AIR, maxSpan: 0, flammable: 0.6, defaultTemp: 20, viscosity: 1 },
  { id: Mat.ASH, name: 'Ash', category: 'flora', state: StateKind.POWDER, color: '#787880', silhouette: 0.25, emissive: 0, density: 650, hardness: 0.02, conductivity: 0.08, electric: 0, tempHigh: 9999, stateHigh: Mat.ASH, tempLow: -9999, stateLow: Mat.ASH, breakInto: Mat.AIR, maxSpan: 0, flammable: 0, defaultTemp: 30, viscosity: 1 },
  { id: Mat.KELP, name: 'Kelp', category: 'flora', state: StateKind.SOLID, color: '#1f6e50', silhouette: 0.15, emissive: 0.05, density: 980, hardness: 0.05, conductivity: 0.2, electric: 0, tempHigh: 180, stateHigh: Mat.ASH, tempLow: -9999, stateLow: Mat.KELP, breakInto: Mat.AIR, maxSpan: 0, flammable: 0.1, defaultTemp: 16, viscosity: 1 },

  // Minerals & Space
  { id: Mat.IRON, name: 'Iron', category: 'mineral', state: StateKind.SOLID, color: '#757d8a', silhouette: 0.35, emissive: 0, density: 7874, hardness: 0.82, conductivity: 0.85, electric: 0.82, tempHigh: 1538, stateHigh: Mat.MOLTEN_IRON, tempLow: -9999, stateLow: Mat.IRON, breakInto: Mat.GRAVEL, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.MOLTEN_IRON, name: 'Molten Iron', category: 'mineral', state: StateKind.LIQUID, color: '#ff8a36', silhouette: 0.0, emissive: 0.9, density: 6980, hardness: 0.2, conductivity: 0.8, electric: 0.7, tempHigh: 9999, stateHigh: Mat.MOLTEN_IRON, tempLow: 1450, stateLow: Mat.IRON, breakInto: Mat.MOLTEN_IRON, maxSpan: 0, flammable: 0, defaultTemp: 1650, viscosity: 3 },
  { id: Mat.GOLD, name: 'Gold', category: 'mineral', state: StateKind.SOLID, color: '#f2c335', silhouette: 0.05, emissive: 0.14, density: 19300, hardness: 0.65, conductivity: 0.92, electric: 0.95, tempHigh: 1064, stateHigh: Mat.MOLTEN_GOLD, tempLow: -9999, stateLow: Mat.GOLD, breakInto: Mat.SAND, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.MOLTEN_GOLD, name: 'Molten Gold', category: 'mineral', state: StateKind.LIQUID, color: '#ffd447', silhouette: 0.0, emissive: 0.85, density: 17310, hardness: 0.2, conductivity: 0.9, electric: 0.8, tempHigh: 9999, stateHigh: Mat.MOLTEN_GOLD, tempLow: 1000, stateLow: Mat.GOLD, breakInto: Mat.MOLTEN_GOLD, maxSpan: 0, flammable: 0, defaultTemp: 1180, viscosity: 3 },
  { id: Mat.COPPER, name: 'Copper', category: 'mineral', state: StateKind.SOLID, color: '#c96b3b', silhouette: 0.15, emissive: 0.04, density: 8960, hardness: 0.7, conductivity: 0.96, electric: 0.98, tempHigh: 1085, stateHigh: Mat.MOLTEN_COPPER, tempLow: -9999, stateLow: Mat.COPPER, breakInto: Mat.GRAVEL, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.MOLTEN_COPPER, name: 'Molten Copper', category: 'mineral', state: StateKind.LIQUID, color: '#ff7d3b', silhouette: 0.0, emissive: 0.88, density: 8020, hardness: 0.2, conductivity: 0.92, electric: 0.85, tempHigh: 9999, stateHigh: Mat.MOLTEN_COPPER, tempLow: 1020, stateLow: Mat.COPPER, breakInto: Mat.MOLTEN_COPPER, maxSpan: 0, flammable: 0, defaultTemp: 1200, viscosity: 3 },
  { id: Mat.QUARTZ, name: 'Quartz Crystal', category: 'mineral', state: StateKind.SOLID, color: '#9cf5ff', silhouette: 0.0, emissive: 0.55, density: 2650, hardness: 0.28, conductivity: 0.35, electric: 0.15, tempHigh: 1710, stateHigh: Mat.MOLTEN_GLASS, tempLow: -9999, stateLow: Mat.QUARTZ, breakInto: Mat.SAND, maxSpan: 0, flammable: 0, defaultTemp: 18, viscosity: 1 },
  { id: Mat.ASTEROID, name: 'Asteroid Rock', category: 'mineral', state: StateKind.SOLID, color: '#393842', silhouette: 0.65, emissive: 0, density: 3100, hardness: 0.74, conductivity: 0.28, electric: 0, tempHigh: 1450, stateHigh: Mat.MAGMA, tempLow: -9999, stateLow: Mat.ASTEROID, breakInto: Mat.GRAVEL, maxSpan: 0, flammable: 0, defaultTemp: -120, viscosity: 1 },
  { id: Mat.COMET_ICE, name: 'Comet Ice', category: 'mineral', state: StateKind.SOLID, color: '#8ad8ff', silhouette: 0.0, emissive: 0.3, density: 920, hardness: 0.32, conductivity: 0.35, electric: 0, tempHigh: 5, stateHigh: Mat.WATER, tempLow: -9999, stateLow: Mat.COMET_ICE, breakInto: Mat.SNOW, maxSpan: 0, flammable: 0, defaultTemp: -170, viscosity: 1 },
  { id: Mat.SPACE_DUST, name: 'Space Dust', category: 'mineral', state: StateKind.POWDER, color: '#a99cff', silhouette: 0.0, emissive: 0.35, density: 450, hardness: 0.05, conductivity: 0.1, electric: 0, tempHigh: 1500, stateHigh: Mat.SPARK, tempLow: -9999, stateLow: Mat.SPACE_DUST, breakInto: Mat.AIR, maxSpan: 0, flammable: 0, defaultTemp: -180, viscosity: 1 },

  // Camp & Cozy Structures
  { id: Mat.TENT_CLOTH, name: 'Tent Canvas', category: 'flora', state: StateKind.SOLID, color: '#c43b31', silhouette: 0.05, emissive: 0.02, density: 420, hardness: 0.12, conductivity: 0.08, electric: 0, tempHigh: 260, stateHigh: Mat.FIRE, tempLow: -9999, stateLow: Mat.TENT_CLOTH, breakInto: Mat.ASH, maxSpan: 0, flammable: 0.5, defaultTemp: 20, viscosity: 1 },
  { id: Mat.EMBER, name: 'Campfire Ember', category: 'special', state: StateKind.SOLID, color: '#ff6a1a', silhouette: 0.0, emissive: 0.92, density: 850, hardness: 0.35, conductivity: 0.25, electric: 0, tempHigh: 1800, stateHigh: Mat.MAGMA, tempLow: 40, stateLow: Mat.HARDWOOD, breakInto: Mat.ASH, maxSpan: 0, flammable: 0, defaultTemp: 420, viscosity: 1 },

  // Advanced Simulant Matter: conductive brine, salt residue, and living light crystal
  { id: Mat.BRINE, name: 'Conductive Brine', category: 'fluid', state: StateKind.LIQUID, color: '#3f8fa8', silhouette: 0.15, emissive: 0.0, density: 1130, hardness: 0, conductivity: 0.62, electric: 0.8, tempHigh: 104, stateHigh: Mat.SALT, tempLow: -18, stateLow: Mat.ICE, breakInto: Mat.WATER, maxSpan: 0, flammable: 0, defaultTemp: 18, viscosity: 2 },
  { id: Mat.SALT, name: 'Salt Residue', category: 'mineral', state: StateKind.POWDER, color: '#e8eef2', silhouette: 0.12, emissive: 0, density: 2160, hardness: 0.15, conductivity: 0.18, electric: 0, tempHigh: 801, stateHigh: Mat.MOLTEN_GLASS, tempLow: -9999, stateLow: Mat.SALT, breakInto: Mat.SAND, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.LUMEN_CRYSTAL, name: 'Lumen Crystal', category: 'mineral', state: StateKind.SOLID, color: '#66ffd8', silhouette: 0.0, emissive: 0.78, density: 2380, hardness: 0.3, conductivity: 0.3, electric: 0.1, tempHigh: 1240, stateHigh: Mat.MOLTEN_GLASS, tempLow: -9999, stateLow: Mat.LUMEN_CRYSTAL, breakInto: Mat.QUARTZ, maxSpan: 0, flammable: 0, defaultTemp: 18, viscosity: 1 },
  { id: Mat.TORCH, name: 'Torchlight', category: 'special', state: StateKind.SOLID, color: '#ffaa33', silhouette: 0.0, emissive: 0.95, density: 500, hardness: 0.15, conductivity: 0.05, electric: 0, tempHigh: 2000, stateHigh: Mat.FIRE, tempLow: -9999, stateLow: Mat.TORCH, breakInto: Mat.AIR, maxSpan: 0, flammable: 0, defaultTemp: 24, viscosity: 1 },
  { id: Mat.WALL_STONE, name: 'Stone Backwall', category: 'earth', state: StateKind.SOLID, color: '#332e3b', silhouette: 0.25, emissive: 0, density: 2400, hardness: 0.45, conductivity: 0.15, electric: 0, tempHigh: 1450, stateHigh: Mat.MAGMA, tempLow: -9999, stateLow: Mat.WALL_STONE, breakInto: Mat.GRAVEL, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.WALL_WOOD, name: 'Timber Backwall', category: 'flora', state: StateKind.SOLID, color: '#452c1e', silhouette: 0.22, emissive: 0, density: 600, hardness: 0.3, conductivity: 0.05, electric: 0, tempHigh: 900, stateHigh: Mat.ASH, tempLow: -9999, stateLow: Mat.WALL_WOOD, breakInto: Mat.ASH, maxSpan: 0, flammable: 0, defaultTemp: 20, viscosity: 1 },
  { id: Mat.CHERRY_LEAVES, name: 'Cherry Blossoms', category: 'flora', state: StateKind.SOLID, color: '#f5a3c7', silhouette: 0.38, emissive: 0.06, density: 280, hardness: 0.05, conductivity: 0.1, electric: 0, tempHigh: 220, stateHigh: Mat.FIRE, tempLow: -9999, stateLow: Mat.CHERRY_LEAVES, breakInto: Mat.AIR, maxSpan: 0, flammable: 0.65, defaultTemp: 20, viscosity: 1 },
  { id: Mat.AUTUMN_LEAVES, name: 'Autumn Foliage', category: 'flora', state: StateKind.SOLID, color: '#df6b28', silhouette: 0.42, emissive: 0.03, density: 290, hardness: 0.05, conductivity: 0.1, electric: 0, tempHigh: 220, stateHigh: Mat.FIRE, tempLow: -9999, stateLow: Mat.AUTUMN_LEAVES, breakInto: Mat.AIR, maxSpan: 0, flammable: 0.7, defaultTemp: 20, viscosity: 1 },
];

export const MATERIAL_DEFS: readonly MaterialDef[] = DEFS;

// Flat typed lookup tables indexed by Mat id (0..255)
export const MAT_STATE = new Uint8Array(256);
export const MAT_DENSITY = new Float32Array(256);
export const MAT_HARDNESS = new Float32Array(256);
export const MAT_CONDUCTIVITY = new Float32Array(256);
export const MAT_ELECTRIC = new Float32Array(256);
export const MAT_TEMP_HIGH = new Float32Array(256);
export const MAT_STATE_HIGH = new Uint8Array(256);
export const MAT_TEMP_LOW = new Float32Array(256);
export const MAT_STATE_LOW = new Uint8Array(256);
export const MAT_BREAK_INTO = new Uint8Array(256);
export const MAT_MAX_SPAN = new Uint8Array(256);
export const MAT_EMISSIVE = new Float32Array(256);
export const MAT_SILHOUETTE = new Float32Array(256);
export const MAT_FLAMMABLE = new Float32Array(256);
export const MAT_DEFAULT_TEMP = new Float32Array(256);
export const MAT_VISCOSITY = new Uint8Array(256);
export const MAT_HEAT_CAPACITY = new Float32Array(256);
export const MAT_NAME: string[] = new Array(256).fill('Air');

// 256x1 RGBA8 palette LUT for WebGL2 fragment shader:
// Row 0: R, G, B base color, A = round(emissive * 255)
// Row 1: R = round(silhouette * 255), G = stateKind * 40, B = round(electric * 255), A = 255
export const MAT_LUT_DATA = new Uint8Array(256 * 2 * 4);

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

for (const d of DEFS) {
  const id = d.id;
  MAT_STATE[id] = d.state;
  MAT_DENSITY[id] = d.density;
  MAT_HARDNESS[id] = d.hardness;
  MAT_CONDUCTIVITY[id] = d.conductivity;
  MAT_ELECTRIC[id] = d.electric;
  MAT_TEMP_HIGH[id] = d.tempHigh;
  MAT_STATE_HIGH[id] = d.stateHigh;
  MAT_TEMP_LOW[id] = d.tempLow;
  MAT_STATE_LOW[id] = d.stateLow;
  MAT_BREAK_INTO[id] = d.breakInto;
  MAT_MAX_SPAN[id] = d.maxSpan;
  MAT_EMISSIVE[id] = d.emissive;
  MAT_SILHOUETTE[id] = d.silhouette;
  MAT_FLAMMABLE[id] = d.flammable;
  MAT_DEFAULT_TEMP[id] = d.defaultTemp;
  MAT_VISCOSITY[id] = d.viscosity;
  MAT_NAME[id] = d.name;

  // Volumetric heat capacity. Density is a good proxy for equal-volume cells: rock and
  // metal hold far more heat per cell than water, air holds almost none.
  MAT_HEAT_CAPACITY[id] =
    d.heatCapacity ?? Math.min(10, Math.max(0.25, d.density / 1000));

  const [r, g, b] = hexToRgb(d.color);
  const o0 = id * 4;
  MAT_LUT_DATA[o0] = r;
  MAT_LUT_DATA[o0 + 1] = g;
  MAT_LUT_DATA[o0 + 2] = b;
  MAT_LUT_DATA[o0 + 3] = Math.round(d.emissive * 255);

  const o1 = (256 + id) * 4;
  MAT_LUT_DATA[o1] = Math.round(d.silhouette * 255);
  MAT_LUT_DATA[o1 + 1] = d.state * 40;
  MAT_LUT_DATA[o1 + 2] = Math.round(d.electric * 255);
  MAT_LUT_DATA[o1 + 3] = 255;
}

// Pairwise Sandboxels reaction table indexed by (matA << 8) | matB
const REACTIONS = new Map<number, ReactionRule>();

function addReaction(a: Mat, b: Mat, rule: ReactionRule, symmetric = false): void {
  REACTIONS.set((a << 8) | b, rule);
  if (symmetric) {
    REACTIONS.set((b << 8) | a, {
      outA: rule.outB === KEEP_MAT ? KEEP_MAT : rule.outB,
      outB: rule.outA === KEEP_MAT ? KEEP_MAT : rule.outA,
      chance: rule.chance,
      tempDelta: rule.tempDelta,
      explodeRadius: rule.explodeRadius,
    });
  }
}

// Dirt/Topsoil + Water -> Mud
addReaction(Mat.TOPSOIL, Mat.WATER, { outA: Mat.MUD, outB: Mat.AIR, chance: 0.14 });
addReaction(Mat.WATER, Mat.TOPSOIL, { outA: Mat.AIR, outB: Mat.MUD, chance: 0.14 });

// Sand + Water -> Wet Sand
addReaction(Mat.SAND, Mat.WATER, { outA: Mat.WET_SAND, outB: Mat.AIR, chance: 0.18 });
addReaction(Mat.WATER, Mat.SAND, { outA: Mat.AIR, outB: Mat.WET_SAND, chance: 0.18 });

// Magma + Water -> Obsidian + Steam (Sandboxels cooling)
addReaction(Mat.MAGMA, Mat.WATER, { outA: Mat.OBSIDIAN, outB: Mat.STEAM, chance: 0.45, tempDelta: -450 });
addReaction(Mat.WATER, Mat.MAGMA, { outA: Mat.STEAM, outB: Mat.OBSIDIAN, chance: 0.45, tempDelta: 120 });

// Magma + Snow/Ice -> Basalt + Steam
addReaction(Mat.MAGMA, Mat.ICE, { outA: Mat.BASALT, outB: Mat.STEAM, chance: 0.5, tempDelta: -500 });
addReaction(Mat.MAGMA, Mat.SNOW, { outA: Mat.BASALT, outB: Mat.STEAM, chance: 0.6, tempDelta: -450 });

// Fire / Spark ignitions
addReaction(Mat.FIRE, Mat.WATER, { outA: Mat.STEAM, outB: Mat.WATER, chance: 0.85, tempDelta: -200 });
addReaction(Mat.WATER, Mat.FIRE, { outA: Mat.WATER, outB: Mat.STEAM, chance: 0.85 });
addReaction(Mat.FIRE, Mat.OIL, { outA: Mat.FIRE, outB: Mat.FIRE, chance: 0.45, tempDelta: 220 });
addReaction(Mat.FIRE, Mat.NATURAL_GAS, { outA: Mat.FIRE, outB: Mat.FIRE, chance: 0.9, tempDelta: 500, explodeRadius: 11 });
addReaction(Mat.SPARK, Mat.NATURAL_GAS, { outA: Mat.FIRE, outB: Mat.FIRE, chance: 0.95, tempDelta: 650, explodeRadius: 13 });
addReaction(Mat.SPARK, Mat.OIL, { outA: Mat.FIRE, outB: Mat.FIRE, chance: 0.6, tempDelta: 250 });
addReaction(Mat.FIRE, Mat.SOFTWOOD, { outA: Mat.FIRE, outB: Mat.FIRE, chance: 0.08, tempDelta: 90 });
addReaction(Mat.FIRE, Mat.HARDWOOD, { outA: Mat.FIRE, outB: Mat.FIRE, chance: 0.04, tempDelta: 70 });
addReaction(Mat.FIRE, Mat.LEAVES, { outA: Mat.FIRE, outB: Mat.FIRE, chance: 0.28, tempDelta: 60 });
addReaction(Mat.FIRE, Mat.VINE, { outA: Mat.FIRE, outB: Mat.FIRE, chance: 0.3, tempDelta: 60 });
addReaction(Mat.FIRE, Mat.GRASS, { outA: Mat.FIRE, outB: Mat.ASH, chance: 0.2 });

// Ash fertilizes topsoil into grass; water slowly erodes sandstone
addReaction(Mat.ASH, Mat.WATER, { outA: Mat.TOPSOIL, outB: Mat.WATER, chance: 0.04 });
addReaction(Mat.WATER, Mat.SANDSTONE, { outA: Mat.WATER, outB: Mat.WET_SAND, chance: 0.0005 });

// Phase 5 simulants: salt dissolves into brine, brine boils down to salt residue,
// and quartz grows into lumen crystal where brine and warmth meet.
addReaction(Mat.SALT, Mat.WATER, { outA: Mat.BRINE, outB: Mat.BRINE, chance: 0.08 });
addReaction(Mat.SALT, Mat.MUD, { outA: Mat.BRINE, outB: Mat.TOPSOIL, chance: 0.02 });
addReaction(Mat.BRINE, Mat.FIRE, { outA: Mat.SALT, outB: Mat.STEAM, chance: 0.5, tempDelta: -120 });
addReaction(Mat.FIRE, Mat.BRINE, { outA: Mat.STEAM, outB: Mat.SALT, chance: 0.5, tempDelta: -120 });
addReaction(Mat.BRINE, Mat.MAGMA, { outA: Mat.SALT, outB: Mat.OBSIDIAN, chance: 0.4, tempDelta: -450 });
addReaction(Mat.LUMEN_CRYSTAL, Mat.BRINE, { outA: Mat.LUMEN_CRYSTAL, outB: Mat.SALT, chance: 0.02 });
addReaction(Mat.QUARTZ, Mat.BRINE, { outA: Mat.LUMEN_CRYSTAL, outB: Mat.SALT, chance: 0.004 });
// Lookup is directional, so the brine-as-active-cell side needs its own entry.
addReaction(Mat.BRINE, Mat.QUARTZ, { outA: Mat.SALT, outB: Mat.LUMEN_CRYSTAL, chance: 0.004 });
addReaction(Mat.QUARTZ, Mat.MAGMA, { outA: Mat.LUMEN_CRYSTAL, outB: Mat.BASALT, chance: 0.01, tempDelta: -120 });
addReaction(Mat.SPARK, Mat.LUMEN_CRYSTAL, { outA: Mat.SPARK, outB: Mat.LUMEN_CRYSTAL, chance: 0.25, tempDelta: 40 });

export function lookupReaction(matA: number, matB: number): ReactionRule | undefined {
  return REACTIONS.get((matA << 8) | matB);
}

export function isSolidMat(mat: number): boolean {
  return MAT_STATE[mat] === StateKind.SOLID || MAT_STATE[mat] === StateKind.POWDER;
}

export function isLiquidMat(mat: number): boolean {
  return MAT_STATE[mat] === StateKind.LIQUID;
}

export function isGasOrEmpty(mat: number): boolean {
  const s = MAT_STATE[mat];
  return s === StateKind.EMPTY || s === StateKind.GAS || s === StateKind.ENERGY;
}

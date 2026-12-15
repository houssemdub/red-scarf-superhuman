# SPECS.md — Technical Specification

## Engine & Memory Layout

### 32-Bit Cellular Encoding (`src/sim/cell.ts`)
Each cell in a `128×128` chunk (`16,384` cells = `64 KB` per chunk) is stored as a single `Uint32`:

| Bits | Width | Field | Details |
| :--- | :--- | :--- | :--- |
| `0..7` | `8` | `materialId` | `0..255` (`46` defined materials in `Mat`) |
| `8..23` | `16` | `tempRaw` | `round((tempC + 200) * 10)` covering `-200.0°C .. +3000.0°C` |
| `24` | `1` | `tickParity` | Anti-double-step parity bit |
| `25..26` | `2` | `flowDir` | `0=none, 1=left, 2=right, 3=airborne/falling` |
| `27..29` | `3` | `state` | Overhang load, electrical charge (`0..7`), or fire/spark lifetime |
| `30..31` | `2` | `variant` | Deterministic `0..3` shade grain |

### Worker Snapshot Pipeline (`src/sim/worker.ts`, `src/sim/workerBridge.ts`)
- Active window defaults to `radius = 4` (`9×9` chunks = `1152×1152` cells; configurable `5×5`, `7×7`, `9×9`). Startup preloads `radius = 5` (`11×11` = `121` chunks).
- Cellular simulation executes on the central `5×5` core (`ChunkManager.getSimBounds()`) with gravity-accelerated falling powders/liquids (`2–3` cells/tick), `1–4` cell horizontal liquid equalization, `1–2` cell rising gases, and Ice thermal hysteresis (`-2°C` freeze / `+4°C` melt).
- Synchronous uncached chunk generation during live `step()` is capped at `1` chunk/tick with directional frontier prewarming ahead of flight velocity so rapid movement stays stutter-free.
- Snapshot transfers via ping-pong `ArrayBuffer` (`RGBA8`, `4 bytes/cell`):
  - `R`: `materialId`
  - `G`: quantized temperature (`0..255`)
  - `B`: `(variant << 6) | (state << 3) | flow`
  - `A`: sky-penetration + emissive + local bleed light byte
- Out-of-window chunks compress via lossless `[uint16 count, uint32 value]` RLE (`src/sim/rle.ts`) into `sessionCache` (`Map<string, Uint8Array>`).

### Rendering & Coordinate Alignment
- **Layer 1 (`WebGLRenderer`):** Fullscreen WebGL2 shader sampling `u_gridTex` (`NEAREST`) + `256×2` `u_matLut`, sky/starfield gradients, cavern backdrop, blackbody thermal incandescence (`>450°C`), and toggleable half-res separable Gaussian bloom FBO. Receives `zoom * viewDpr` to align physical pixels with Layer 2.
- **Layer 2 (`OverlayRenderer`):** Canvas 2D with `imageSmoothingEnabled = false` and `setTransform(dpr, 0, 0, dpr, 0, 0)`. Draws world-grid pixel-art protagonist (`13–14` cells tall), 16-node Verlet red scarf, 11 transformation auras, 49 power VFX, and pixel wildlife sprites.

### Vertical World Strata (`src/types.ts`, `src/world/worldGen.ts`)
- `wy < -1400` (`Y_SPACE`): Outer Space (`0.0g`), asteroids, comet ice, moonlets, space dust.
- `-1400 <= wy < -850` (`Y_EXOSPHERE`): Exosphere gravity gradient (`0.0g → 1.0g`).
- `-850 <= wy < -350` (`Y_TROPOSPHERE`): Troposphere cloud banks.
- `-350 <= wy < 280`: Surface Biomes (Meadow, Ancient Forest, Terraced Canyon, Alpine Glacier, Ocean) + flattened Spawn Campsite at `wx = 0` (`getSpawnCampY`).
- `280 <= wy < 1600` (`Y_CAVES_START..Y_DEEP_CORE`): Interconnected caverns, Glowing Moss Grottos, Crystal Cathedrals, oil/gas, ores.
- `wy >= 1600` (`Y_DEEP_CORE`): Basalt, obsidian, bedrock, 1350°C magma rivers, quartz geodes.

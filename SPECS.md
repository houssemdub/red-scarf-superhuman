# SPECS.md — Technical Specification

## Engine & Memory Layout

### 32-Bit Cellular Encoding (`src/sim/cell.ts`)
Each cell in a `128×128` chunk (`16,384` cells = `64 KB` per chunk) is stored as a single `Uint32`:

| Bits | Width | Field | Details |
| :--- | :--- | :--- | :--- |
| `0..7` | `8` | `materialId` | `0..255` (`49` defined materials in `Mat`) |
| `8..23` | `16` | `tempRaw` | `round((tempC + 200) * 10)` covering `-200.0°C .. +3000.0°C` |
| `24` | `1` | `tickParity` | Anti-double-step parity bit |
| `25..26` | `2` | `flowDir` | `0=none, 1=left, 2=right, 3=airborne/falling` |
| `27..29` | `3` | `state` | Overhang load, electrical charge (`0..7`), or fire/spark lifetime |
| `30..31` | `2` | `variant` | Deterministic `0..3` shade grain |

### Worker Snapshot Pipeline (`src/sim/worker.ts`, `src/sim/workerBridge.ts`)
- Active window defaults to `radius = 5` (`11×11` chunks = `1408×1408` cells; configurable `5×5`, `7×7`, `9×9`, `11×11` in Settings). Startup preloads the configured window (`121` chunks at the default `11×11`). Physics simulates the central `5×5` chunks via `ChunkManager.getSimBounds()`.
- Cellular simulation executes on the central `5×5` core (`ChunkManager.getSimBounds()`, capped with `Math.min(2, radius)`) with gravity-accelerated falling powders (`4–5` cells/tick), fast liquids falling `4–7` cells and spreading up to `8`, slow magma oozing `1–3`, rising gases `1–3` (up to 4 with buoyancy), and Ice thermal hysteresis (`-2°C` freeze / `+4°C` melt).
- Synchronous uncached chunk generation during live `step()` is capped at `1` chunk/tick with directional frontier prewarming ahead of flight velocity so rapid movement stays stutter-free.
- Snapshot transfers via ping-pong `ArrayBuffer` (`RGBA8`, `4 bytes/cell`):
  - `R`: `materialId`
  - `G`: quantized temperature (`0..255`)
  - `B`: `(variant << 6) | (state << 3) | flow`
  - `A`: sky-penetration + emissive + local bleed light byte. Bleed relaxes in four directions (left/right/up/down) so light both lifts cave floors and falls from glowing ceilings; the per-cell decay comes from `MAT_BLEED_DECAY`, dimmest 18 (air) to 52 (dense rock).
- Out-of-window chunks persist in `sessionCache` (`Map<string, Uint8Array>`) using a self-tagging codec (`src/sim/rle.ts`): a leading format byte selects either RLE (`0x01`, 6-byte `[uint16 count, uint32 value]` runs) or raw storage (`0x00`, the `Uint32Array` bytes verbatim). Raw wins whenever RLE would expand the chunk, capping worst-case cost at `65,537` bytes instead of `98,304`.
- Only the dirty rectangle (padded by the 16-cell light-bleed radius) plus any overlay rectangles is repacked each tick; the whole window is repacked only when the origin moves, the sun-angle bucket changes, or a full refresh is requested. The same rectangle drives `texSubImage2D` (`UNPACK_ROW_LENGTH` / `SKIP_PIXELS` / `SKIP_ROWS`), and the previous overlay rectangle is repacked so projectile pixels never ghost.

### Rendering & Coordinate Alignment
- **Layer 1 (`WebGLRenderer`):** Fullscreen WebGL2 shader sampling `u_gridTex` (`NEAREST`) + `256×2` `u_matLut`, sky/starfield gradients, cavern backdrop, blackbody thermal incandescence (`>450°C`), and toggleable half-res separable Gaussian bloom FBO. Receives `zoom * viewDpr` to align physical pixels with Layer 2. The shader also animates water shimmer, gas-density advection, lava churn, the Void tint, and screen-space refraction.
- **Layer 2 (`OverlayRenderer`):** Canvas 2D with `imageSmoothingEnabled = false` and `setTransform(dpr, 0, 0, dpr, 0, 0)`. Draws world-grid pixel-art protagonist (`13–14` cells tall), 16-node Verlet red scarf, optional autonomous Blue-Scarf Clone (`CloneAgent` with 6 AI directives, Friend/Enemy stances, and 6 scarf palettes), 11 transformation auras, 29 power VFX, pixel wildlife sprites, and 60 fps screen-space rain/snow.
- **Cloud flight:** at speed, `PlayerController` samples cloud density around the hull. The wake pushes non-solid cells radially with a backward bias, a wind cone sheds vapor behind the hero, and the overlay draws a growing vapor cone with three shock diamonds plus vapor puffs and ribbons.

### Vertical World Strata (`src/types.ts`, `src/world/worldGen.ts`)
- `wy < -1950` (`Y_VOID_START`): **The Void** — empty, star-dimmed near-black band above outer space. World ceiling at `-2400` (`Y_WORLD_TOP`).
- `-1950 <= wy < -1400` (`Y_SPACE`): Outer Space (`0.0g`), sparse asteroids, comet ice, moonlets, space dust. No space bodies cross into the Void.
- `-1400 <= wy < -850` (`Y_EXOSPHERE`): Exosphere gravity gradient (`0.0g → 1.0g`).
- `-850 <= wy < -350` (`Y_TROPOSPHERE`): Troposphere cloud banks.
- `-350 <= wy < 280`: Surface Biomes (Meadow, Ancient Forest, Terraced Canyon, Alpine Glacier, Ocean) + flattened Spawn Campsite at `wx = 0` (`getSpawnCampY`).
- `280 <= wy < 1600` (`Y_CAVES_START..Y_DEEP_CORE`): Interconnected caverns, Glowing Moss Grottos, Crystal Cathedrals, oil/gas, ores.
- `1600 <= wy < 2280`: Deep core — basalt, obsidian, bedrock, 1350°C magma rivers, quartz geodes.
- `2280 <= wy < 2544` (`Y_LAVA_SEA..Y_LAVA_FLOOR`): **Molten Sea** — a bottom-wide lava pool with an undulating shoreline and obsidian crust flecks.
- `2544 <= wy < 2600` (`Y_LAVA_FLOOR..Y_WORLD_BOTTOM`): Solid bedrock floor. Everything below `Y_WORLD_BOTTOM` is bedrock. The protagonist is clamped to the vertical world bounds.

### Worldgen Density
Asteroids, clouds, trees, surface props, kelp, and caves use world-space slots with low placement probability. Empty space is the default; remaining landmarks are deterministic and seam-aligned. The spawn campsite and its two framing trees bypass random placement.

Alpine glacier tarns (`computeGlacierBasinTops` in `src/world/worldGen.ts`) fill only real bowls: for each alpine column in `sy ∈ [-140, -8]`, a bounded rim search over 40 cells on each side sets the water surface to `max(leftMinRim, rightMinRim)` (the trapping-rain-water level), clamped to `sy - 20` deep. Ice occupies the top 5 cells above the surface. Columns without a higher rim on both sides stay dry, so no rectangular sheet can float where a slope crosses a fixed altitude; the function depends only on world-space surface heights, keeping it seam-aligned across chunk borders.

### Verification
- `npm test` — 102 Vitest checks (physics, worldgen, codec, bridge, player, clone, barrage, snapshot).
- `npm run build` — `tsc --noEmit` plus Vite production bundle.
- `RUN_BENCH=1 npx vitest run tests/bench/perf.bench.test.ts` — opt-in timing report; no wall-clock assertions in CI.

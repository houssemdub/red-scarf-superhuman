# DOCS.md — Developer & Player Documentation

## Overview

**Red Scarf: Superhuman** is a purely client-side 2D cellular-physics superhuman sandbox built with TypeScript, WebGL2, Web Workers, Canvas 2D pixel-art rendering, and procedural Web Audio. There is no forced combat loop, no health bar, and no mandatory fail state—the focus is kinetic freedom, elemental chain reactions, peaceful exploration, and optional rivalry with the Blue-Scarf Clone. The playable world runs from the Void above outer space down to the Molten Sea at the planetary floor.

## Project Structure

```text
Red-Scarf/
├── index.html                  # App entry + PWA manifest link
├── public/
│   ├── manifest.webmanifest    # Offline PWA manifest
│   ├── sw.js                   # Service Worker for offline caching
│   └── icons/                  # Transparent-BG pixel-art PWA icons
├── src/
│   ├── main.ts                 # Game loop, DPR sync, camera, spawn & UI wiring
│   ├── types.ts                # Shared enums, 11 Evolution Stages, 29 Powers, Worker protocol
│   ├── styles.css              # Zero-blur Ink, Bone & Crimson theme
│   ├── audio/soundEngine.ts    # Procedural Web Audio synthesizer & bass limiter
│   ├── ecosystem/ecosystem.ts  # Sparse peaceful wildlife with per-chunk caps
│   ├── input/inputManager.ts   # ZQSD/WASD/Arrows + custom keybinds + mouse/wheel
│   ├── player/
│   │   ├── ikRig.ts            # Clamped 2-bone IK + 13-14px pixel-hero pose blender
│   │   ├── scarf.ts            # 16-node Verlet crimson/blue scarf + Mach ribbons
│   │   ├── cloneAgent.ts       # Smart autonomous Blue-Scarf Clone AI (Friend / Enemy)
│   │   └── playerController.ts # Movement, flight, meditation, anti-stuck, 11 stages
│   ├── powers/powerSystem.ts   # 29 powers + dual-mode Tap/Hold Radial Wheel
│   ├── render/
│   │   ├── pixelDraw.ts        # Integer world-grid Bresenham/pixel sprite rasterizer
│   │   ├── webglRenderer.ts    # WebGL2 terrain/sky/starfield + separable Gaussian bloom
│   │   └── overlayRenderer.ts  # Pixel-art hero, 16-node scarf, 11 auras, VFX, wildlife
│   ├── sim/
│   │   ├── cell.ts             # 32-bit packed cell format
│   │   ├── materials.ts        # 49 materials + WebGL2 LUT + Sandboxels reactions
│   │   ├── rle.ts              # Lossless Uint32Array RLE codec
│   │   ├── chunkManager.ts     # Active window, chunk sleeping, tagged RLE cache, dirty rect
│   │   ├── physicsStep.ts      # Gravity, fluids, heat, electricity, collapse, weather, powers
│   │   ├── worker.ts           # Dedicated physics Web Worker
│   │   └── workerBridge.ts     # Transferable ping-pong bridge & WorldGridView
│   ├── ui/
│   │   ├── cloneMenu.ts        # Clone Control Menu (Spawn, Friend/Enemy, AI directives, powers, scarf)
│   │   ├── hud.ts              # Minimalist telemetry, power bar, Radial Wheel
│   │   ├── loadingScreen.ts    # Minecraft-style spiral chunk grid loader
│   │   ├── sandboxDrawer.ts    # Material brushes, geometry tools, weather/time/teleports
│   │   └── settingsModal.ts    # Controls, Graphics, Simulation (border/grid/reset), Audio
│   └── world/
│       ├── noise.ts            # Seeded PRNG + 2D Simplex/FBM/Ridged noise
│       └── worldGen.ts         # Bounded strata: Void → space → surface → caves → lava sea
├── tests/                      # Vitest unit, physics, worldgen, player & barrage suites
│   └── bench/perf.bench.test.ts # Opt-in RUN_BENCH=1 timing report
├── vitest.config.ts            # CI-safe test/hook timeouts
└── vite.config.ts              # Relative base, ES worker build
```

## Gameplay Systems

### Spawn & Meditation (`M`)
- Every new world preloads the configured loaded window (default `11×11`, 121 chunks) with a Minecraft-style spiral loader (central `5×5` physics) and spawns the hero in **Meditation Pose** levitating calmly above a glowing stone-ringed campfire beside a two-story log cabin and an A-frame tent.
- Pressing `M` toggles cross-legged lotus meditation on the ground or in mid-air, gaining passive Mastery (`+1.5/s`) and calming nearby wildlife.

### Vast Quiet World
The world favors negative space. Asteroid belts, cloud banks, trees, caves, kelp groves, and landmarks are placed in rare world-space slots, so long stretches of open sky, meadow, ocean, and solid rock separate each feature. Remaining caves lean toward occasional large vaults instead of dense tunnel lattices. Placement stays deterministic and seam-aligned across chunk borders; the spawn campsite and its two framing trees stay fixed.

The vertical world is bounded. **The Void** caps the sky above outer space with a darkened, star-dimmed band and no asteroids. At the bottom, a wide **Molten Sea** of 1350°C lava rests on a solid bedrock floor, with an undulating shoreline and obsidian crust flecks. The protagonist cannot fly past either bound. `B` Sandbox Tools includes **The Void** and **Lava Sea** teleport bookmarks.

Alpine glacier tarns only form inside genuine bowls: each alpine column derives its water surface from the lower of the highest rims within 40 cells (classic trapping-rain-water level, capped at 20 cells deep), so tarns sit flat between cliffs with an ice cap on top instead of forming rectangular sheets where slopes cross a fixed altitude.

### Side Panels
The top-right **Clone Control** menu and the right-side **Sandbox Tools** drawer are mutually exclusive: opening one closes the other, so they never stack on top of each other.

### Particle Motion & Weather
- Powders fall up to 5 cells/tick; fast liquids fall up to 7 and spread up to 8; magma is viscous but visibly oozes; gases rise up to 4 cells.
- Rain and snow render as dense screen-space streaks/flakes at render rate, so weather reads at 60 fps even when the cellular tick is busy.
- Cloud, smoke, and steam density advects in the shader between ticks; lava and molten metals churn with an animated convective pulse.
- Flying fast through clouds parts vapor radially, shreds a backward contrail, and grows a jet-style vapor cone with shock diamonds. Entering a cloud bank supersonically adds a soft sonic crack.

### 11 Evolution Stages (`T` / `G` / `Hold C`)
| Stage | Name | Speed / Power | Signature Visual |
| :--- | :--- | :--- | :--- |
| `BASE` | Base Form | `1.0×` / `1.0×` | Pure black silhouette, crimson scarf |
| `I` | Awakened Surge | `1.8×` / `1.6×` | Golden-amber flames & rising sparks |
| `II` | Voltaic Tempest | `2.5×` / `2.3×` | Emerald-cyan plasma & branching lightning |
| `III` | Crimson Overdrive | `3.3×` / `3.1×` | Blazing crimson-white volcanic aura |
| `IV` | Solar Corona | `4.2×` / `4.0×` | Molten gold-orange corona + ambient heat |
| `V` | Void Eclipse | `5.2×` / `5.2×` | Obsidian singularity + violet lensing |
| `VI` | Ascended Luminescence | `6.5×` / `6.8×` | Silver-white crystalline rings + zero recoil |
| `VII` | Tempest Sovereign | `7.5×` / `8.5×` | Electric cyan-gold storm aura |
| `VIII` | Chronos Fracture | `8.8×` / `10.6×` | Cobalt-mint temporal fracture rings |
| `IX` | Abyssal Nova | `10.2×` / `13.0×` | Magenta-pink nova corona |
| `X` | Scarlet Zenith | `12.2×` / `16.5×` | Radiant scarlet-gold zenith aura |

### 29 Superhuman Powers (`Tab` or `Middle Click`)
The radial wheel lists all 29 abilities from `POWER_LIST` (`src/types.ts`). Each holds its own trigger hint in the HUD and wheel.

- **Elemental:** Heat Vision, Cryo Breath, Hydro Jet, Sky Lightning, Solar Supernova, Ki Blast Barrage
- **Force:** Kamehameha Wave, Telekinesis, Sonic Shockwave, Magneto Pulse, Gravity Well
- **Cosmic:** Death Supernova, Hakai (Destruction), Spirit Bomb, Void Annihilation, Meteor Call, Orbital Laser, Plasma Arc, Portal Gate
- **Alchemical:** Magma Surge
- **Utility:** Taiyōken Flash, Super Breath, Supersonic Focus, Protective Aura
- **Spatial / Temporal:** Instant Trans., Blink Dash, Phase Tunneling, Implosion Singularity, Arc Chain

### Blue-Scarf Clone (`CLONE` menu)
Spawn one autonomous clone with its own cobalt-blue 16-node Verlet scarf. It reuses the same `PlayerController` and `PowerSystem` through a virtual input layer, so it can fly, meditate, use all 29 powers, transform, and react to hazards.

- **Stance:** Friend (default) or Enemy. Friend assists, follows, clears terrain, cools hazards, and meditates with you. Enemy hunts, clashes, and knocks the hero back.
- **Directives:** Auto, Follow, Guard, Roam, Mirror, Aggro.
- **Tuning:** aggression, flight stance, synchronized or manual stage `0–10`, power output, spacing, and a 29-power loadout lock.
- **Tactics:** Protective Aura, Force Meditate, Auto-Recover, Hazard Dodge, Supersonic Rush, Afterimages.
- **Commands:** Swap, Anchor, Fire, Clap. Six scarf palettes: Blue, Cyan, Violet, Gold, Emerald, Silver.

### World Persistence & Border
- Generated and modified chunks stay cached in RAM for the current browser session—destroyed craters and carved caves stay permanent when you leave and return. Chunks use a self-tagging codec: RLE for uniform terrain, raw storage when compression would expand the data.
- Closing the browser tab or clicking **Reset World** in `Esc` Settings clears the session world.
- **World Border** (`1.5k`, `3k`, `6k`, `12k`, `None`) can be configured in `Esc` Settings → Simulation.

### Thermal Mass
Every material carries a volumetric heat capacity, defaulting to `clamp(density / 1000, 0.25, 10)` and overridable per material. Heat exchange between two cells is split by capacity, so total heat is conserved while rock and dense metal absorb far more energy than water or air. This is what lets obsidian crusts and geothermal pockets persist against magma and plasma.

### Screen-Space Refraction
Heat haze and Mach shockwave distortion run in the composite pass, gated by **Settings  → Graphics  → Heat Haze & Shockwave Refraction** (on by default). Haze is masked by bloom luminance, so it appears over lava, fire and solar cores with no extra texture. Supersonic flight adds a radial refraction ring at the hero. Disable it for crisp 1:1 pixel rendering.

### Advanced Simulants
- **Conductive Brine** — salt dissolving into water. It carries electricity like metal, freezes into ice below `-18°C`, and boils down to salt residue above `104°C`.
- **Salt Residue** — the powder left behind when brine boils dry. Dissolves back into brine on contact with water or mud.
- **Lumen Crystal** — grows where brine meets quartz (or magma), and emits soft ambient light into the lighting pass.
- **Worldgen:** roughly one cave pool in sixteen is saline, and one crystal-cathedral canopy in sixteen is lumen crystal, so both are findable without brushing.

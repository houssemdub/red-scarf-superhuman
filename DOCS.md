# DOCS.md — Developer & Player Documentation

## Overview

**Red Scarf: Superhuman** is a purely client-side 2D cellular-physics superhuman sandbox built with TypeScript, WebGL2, Web Workers, Canvas 2D pixel-art rendering, and procedural Web Audio. There are zero enemies, health bars, or forced combat loops—the focus is kinetic freedom, elemental chain reactions, and peaceful world exploration from the planetary core to zero-gravity outer space.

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
│       └── worldGen.ts         # 5 vertical strata, biomes, caves, campsite (campfire + tent)
└── tests/                      # Vitest unit, physics, worldgen & player suites
```

## Gameplay Systems

### Spawn & Meditation (`M`)
- Every new world preloads an `11×11` (121-chunk) area with a Minecraft-style spiral loader (`9×9` active loaded window, central `5×5` physics) and spawns the hero in **Meditation Pose** levitating calmly above a glowing stone-ringed campfire beside an A-frame tent.
- Pressing `M` toggles cross-legged lotus meditation on the ground or in mid-air, gaining passive Mastery (`+1.5/s`) and calming nearby wildlife.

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
Includes elemental, kinetic, spatial, tectonic, and cosmic abilities (plus 14 core signature powers below):
1. **Heat Vision** (`HOLD LMB`) — Dual thermal beams that melt rock/sand into magma/glass.
2. **Charged Beam Wave** (`HOLD & RELEASE LMB`) — Carves tunnels through terrain.
3. **Telekinesis** (`HOLD LMB/RMB + E`) — Grip/hurl cells or compress into an exploding Meteor Core.
4. **Cryo Breath** (`HOLD LMB`) — Freezes water to ice and magma to obsidian/basalt.
5. **Super Breath** (`HOLD LMB`) — Zero-heat wind gust that parts water and sand.
6. **Sonic Shockwave** (`CLICK LMB / A`) — Radial kinetic pressure blast.
7. **Blink Dash** (`CLICK LMB`) — Instant teleport toward cursor with afterimage.
8. **Gravity Well** (`HOLD LMB`) — Swirling orbital singularity pulling loose matter.
9. **Protective Aura** (`CLICK LMB / F`) — Repulsive forcefield for underwater pockets & earth boring.
10. **Supersonic Focus** (`HOLD LMB / SHIFT`) — Mach-cone burst & aerodynamic wake.
11. **Sky Lightning** (`CLICK / HOLD LMB`) — Branching lightning bolts electrifying water/metals.
12. **Tectonic Pillar** (`CLICK / HOLD LMB`) — Raises granite/sandstone monoliths from ground.
13. **Solar Supernova** (`HOLD & RELEASE LMB`) — Miniature sun projectile that radiates heat and detonates.
14. **Void Annihilation** (`HOLD LMB`) — Disintegrates obsidian & bedrock into space dust with zero heat.
15. **Implosion Singularity** (`HOLD & RELEASE LMB`) — Drags matter into a collapsing core, then detonates it outward as a shockwave.
16. **Arc Chain** (`HOLD LMB`) — Lightning that leaps between up to four nearby conductors (water, brine, metals, magma).
17. **Thermal Inversion** (`HOLD LMB`) — Mirrors the local heat gradient about its mean, so magma freezes while ice flash-boils.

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

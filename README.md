<div align="center">

<img src="./assets/readme-banner.png" alt="Red Scarf: Superhuman" width="760" />

[![Play Live](https://img.shields.io/badge/▶_Play_Live-GitHub_Pages-d91e26?style=for-the-badge&logo=githubpages&logoColor=white)](https://houssemdub.github.io/red-scarf-superhuman/)
[![Deploy Status](https://img.shields.io/github/actions/workflow/status/houssemdub/red-scarf-superhuman/deploy.yml?branch=main&style=for-the-badge&label=Deploy)](https://github.com/houssemdub/red-scarf-superhuman/actions)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](./tsconfig.json)
[![WebGL2](https://img.shields.io/badge/WebGL2-60_FPS-990000?style=for-the-badge&logo=webgl&logoColor=white)](./src/render/webglRenderer.ts)
[![Tests](https://img.shields.io/badge/Tests-103_Passing-366832?style=for-the-badge&logo=vitest&logoColor=white)](./tests)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-1f2430?style=for-the-badge)](./package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-b83218?style=for-the-badge)](./LICENSE)

*A quiet, living cellular world. An ordinary man. An extraordinary gift—and the freedom to master it.*

</div>

---

<p align="center">
  <img src="./assets/hero-flying.png" alt="Red Scarf Superhero" width="180" />
  <img src="./assets/hero-meditate-camp.png" alt="Meditating Hero at Spawn Campfire and Tent" width="320" />
</p>

**Red Scarf: Superhuman** fuses real-time cellular automata physics (`54` interactive materials, thermal phase loops, electricity, structural collapse, weather) with kinetic superhuman freedom—from walking calmly through sunlit meadows, cherry blossom groves, autumn maple woods, bamboo mist groves, misty swamps, redwood highlands, frozen taiga, and aurora-lit tundra to shattering mountains, boiling oceans, and flying into zero-gravity outer space.

- **Peaceful by Default, Rival Optional:** Pure tactile exploration, elemental chain reactions, and self-mastery — or spawn a smart Blue-Scarf Clone (**Friend** by default, switchable to **Enemy** rival).
- **Pixel-Art IK Hero & 16-Node Verlet Scarf:** World-grid-locked stickman silhouette, responsive locomotion, super-launches, 3-point landings, and **`M` Meditation Pose**.
- **11 Evolution Stages & 29 Powers:** Transform (`T`/`G`/`Hold C`) from Base Form through X Scarlet Zenith and wield all 29 abilities via the slow-motion **`Tab` Radial Wheel**.
- **Autonomous Blue-Scarf Clone:** Spawn a single smart AI clone (`CLONE` menu in top-right HUD) wearing a blue scarf (plus 5 unlockable palette presets) — loyal **Friend** wingman by default or **Enemy** rival combatant, with 6 AI directives (`Auto`, `Follow`, `Guard`, `Roam`, `Mirror`, `Aggro`), aggression/flight stances, manual stage & power output sliders, 29-power loadout lock, `Swap`/`Anchor`/`Fire`/`Clap` commands, and tactical switches.
- **Minecraft-Style Session Persistence:** `11×11` (121-chunk) spiral preloader by default (window configurable `5×5`–`11×11` in Settings) with directional prewarming, RLE in-session chunks (destroyed terrain never regenerates until tab close or `Reset World`), and configurable bedrock World Border. Physics simulates the central `5×5` core.
- **Bounded Vertical World:** **The Void** caps the sky above sparse outer space, and a bottom-wide **Molten Sea** rests on a bedrock floor. The protagonist is clamped between `Y_WORLD_TOP` and the lava floor.
- **Vast Quiet Worldgen & Pixel-Art Landmarks:** Sparse asteroid belts, rare cloud banks, biome-specific tree groves (including **Cherry Blossom Grove**, **Aurora Borealis**, and **Barren Wastes**), 9 ground-anchored pixel-art structures (up to the 240×140 **Grand Citadel** with non-blocking interior back-walls and non-burning torches), configurable **World Gen** settings in `Esc`, and a **Structure Spawner** in the `B` Sandbox Drawer.
- **Dynamic Atmosphere & Biome VFX:** Canopy-spawned falling leaves & sakura petals, curling white wind-breeze ribbons, and smoothly blended biome + time-of-day sky layers (dawn mist, noon sunbeams, sunset glow, night stars/moon, and undulating Aurora Borealis curtains).
- **Snappy Falling-Sand Physics:** Gravity-accelerated falling powders & fluids, natural water equalization, thermal phase loops, electricity, and non-blocking clouds, smoke, snow, and dust.
- **Lively Particle Motion:** Faster powders, liquids, magma, and gases, dense screen-space rain and snow streaks at render rate, and shader-side advection for clouds/smoke plus churning lava. High-speed cloud flight parts vapor radially, shreds a contrail, and adds a jet-style vapor cone with shock diamonds.
- **Layered Ki Blast Barrage:** Alternating-hand volley with muzzle star-flares, weaving golden comet tracers, orbiting ki motes, additive sparks, and twin-shell impact bursts. Every fifth shot is a heavier tracer.
- **Ultimate Kamehameha:** Cupped two-palm charge with counter-rotating containment rings, spiral motes, and discharge arcs; the wave fires as a tapered plasma sheath with a white-hot core, twin ki helices, crawling arcs, traveling shock bands, a muzzle bell, and a blooming impact. Splashback sparks boil off the tip while the beam sustains.

<div align="center">
  <img src="./assets/evolution-stages.png" alt="11 Evolution Stages" width="640" />
  <br />
  <sub>Base Form · I Awakened Surge · II Voltaic Tempest · III Crimson Overdrive · IV Solar Corona · V Void Eclipse · VI Ascended Luminescence (plus VII–X in-game)</sub>
</div>

---

## Controls (`ZQSD` default — switch to `WASD` or `Arrows` in `Esc` Settings)

| Action | Default (`ZQSD`) | Notes |
| :--- | :--- | :--- |
| Move / Omnidirectional Flight | `Z` `Q` `S` `D` | Double-tap `Q` or `D` to dash |
| Jump / Hover / Super-Launch | `Space` | Hold on ground to crouch-launch; tap mid-air to hover/fly |
| Supersonic Boost | `Shift` | Mach cone, vapor cone with shock diamonds, and radial cloud shredding |
| Meditation Pose | `M` | Lotus levitation, calms wildlife, passive Mastery |
| 29-Power Radial Wheel | `Tab` / `Middle Click` | Tap to toggle OR hold & release |
| Primary Power / Telekinesis | `Left Click` / `Right Click` | `Hold E` during Telekinesis to compress Meteor Core |
| Sonic Shockwave / Protective Aura | `A` / `F` | Instant kinetic pulse / dry ocean & earth-boring bubble |
| Transform Up / Down / Charge | `T` / `G` / `Hold C` | Cycle through all 11 Evolution Stages |
| Power Output (`0–100`) | `Scroll` / `1`–`0` | Continuous precision throttling |
| Sandbox Tools / Settings | `B` / `Esc` | Brushes, weather, time, teleports (Void, Space, Sky, Surface, Caves, Lava Sea, Core), World Border & Reset World |
| Clone Control Menu | `CLONE` button (top-right HUD) | Spawn/despawn Blue-Scarf Clone, Friend/Enemy, AI directives, powers, stage, aura, scarf palette |

---

## Quick Start

```bash
npm install
npm run dev       # Local dev server (http://localhost:5173)
npm test          # Run Vitest unit & physics suite (103 tests)
npm run build     # Typecheck + production static bundle in ./dist
npm run preview   # Preview ./dist locally
```

## Documentation

- [DOCS.md](./DOCS.md) — Architecture overview, 11 stages, 29 powers, and gameplay guide
- [SPECS.md](./SPECS.md) — 32-bit cell encoding, Web Worker protocol, WebGL2 & world strata specs
- [REQUIREMENTS.md](./REQUIREMENTS.md) — Browser & development toolchain requirements
- [AGENTS.md](./AGENTS.md) — Guidelines for AI coding agents and contributors
- [CONTRIBUTING.md](./CONTRIBUTING.md) — Local setup, verification workflow, and PR notes
- [CHANGELOG.md](./CHANGELOG.md) — Version history
- [LICENSE](./LICENSE)

## GitHub Pages Deployment

Push this repository to GitHub (`main` or `master`), then enable **Repository Settings → Pages → Build and deployment → Source: GitHub Actions**. The workflow in [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) runs tests, builds `./dist` with relative paths (`base: './'`), and deploys automatically.

<div align="center">
  <img src="./assets/readme-footer.png" alt="Red Scarf: Superhuman" width="480" />
</div>

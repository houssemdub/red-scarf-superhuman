<div align="center">

<img src="./assets/readme-banner.png" alt="Red Scarf: Superhuman" width="760" />

[![Build & Deploy](https://img.shields.io/badge/GitHub%20Pages-Ready-d91e26?style=flat-square)](./.github/workflows/deploy.yml)
[![Zero Dependencies](https://img.shields.io/badge/Runtime%20Dependencies-0-1f2430?style=flat-square)](./package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-366832?style=flat-square)](./LICENSE)

*A quiet, living cellular world. An ordinary man. An extraordinary gift—and the freedom to master it.*

</div>

---

<p align="center">
  <img src="./assets/hero-flying.png" alt="Red Scarf Superhero" width="180" />
  <img src="./assets/hero-meditate-camp.png" alt="Meditating Hero at Spawn Campfire and Tent" width="320" />
</p>

**Red Scarf: Superhuman** fuses real-time cellular automata physics (`46` interactive materials, thermal phase loops, electricity, structural collapse, weather) with kinetic superhuman freedom—from walking calmly through sunlit meadows and meditating beside your campfire to shattering mountains, boiling oceans, and flying into zero-gravity outer space.

- **Zero Enemies:** Pure tactile exploration, elemental chain reactions, and self-mastery.
- **Pixel-Art IK Hero & 16-Node Verlet Scarf:** World-grid-locked stickman silhouette, responsive locomotion, super-launches, 3-point landings, and **`M` Meditation Pose**.
- **7 Evolution Stages & 14 Powers:** Transform (`T`/`G`/`Hold C`) from Base Form to Ascended Luminescence and wield all 14 abilities via the slow-motion **`Tab` Radial Wheel**.
- **Minecraft-Style Session Persistence:** `11×11` (121-chunk) spiral preloader + `9×9` loaded world window with directional prewarming, RLE in-session chunks (destroyed terrain never regenerates until tab close or `Reset World`), and configurable bedrock World Border.
- **Snappy Falling-Sand Physics:** Gravity-accelerated falling powders & fluids, natural water equalization, thermal phase loops, electricity, and non-blocking clouds, smoke, snow, and dust.

<div align="center">
  <img src="./assets/evolution-stages.png" alt="7 Evolution Stages" width="640" />
  <br />
  <sub>Base Form · I Awakened Surge · II Voltaic Tempest · III Crimson Overdrive · IV Solar Corona · V Void Eclipse · VI Ascended Luminescence</sub>
</div>

---

## Controls (`ZQSD` default — switch to `WASD` or `Arrows` in `Esc` Settings)

| Action | Default (`ZQSD`) | Notes |
| :--- | :--- | :--- |
| Move / Omnidirectional Flight | `Z` `Q` `S` `D` | Double-tap `Q` or `D` to dash |
| Jump / Hover / Super-Launch | `Space` | Hold on ground to crouch-launch; tap mid-air to hover/fly |
| Supersonic Boost | `Shift` | Mach cone & aerodynamic wake |
| Meditation Pose | `M` | Lotus levitation, calms wildlife, passive Mastery |
| 14-Power Radial Wheel | `Tab` / `Middle Click` | Tap to toggle OR hold & release |
| Primary Power / Telekinesis | `Left Click` / `Right Click` | `Hold E` during Telekinesis to compress Meteor Core |
| Sonic Shockwave / Protective Aura | `A` / `F` | Instant kinetic pulse / dry ocean & earth-boring bubble |
| Transform Up / Down / Charge | `T` / `G` / `Hold C` | Cycle through all 7 Evolution Stages |
| Power Output (`0–100`) | `Scroll` / `1`–`0` | Continuous precision throttling |
| Sandbox Tools / Settings | `B` / `Esc` | Brushes, weather, time, teleports, World Border & Reset World |

---

## Quick Start

```bash
npm install
npm run dev       # Local dev server (http://localhost:5173)
npm test          # Run Vitest unit & physics suite (55 tests)
npm run build     # Typecheck + production static bundle in ./dist
npm run preview   # Preview ./dist locally
```

## Documentation

- [DOCS.md](./DOCS.md) — Architecture overview, 7 stages, 14 powers, and gameplay guide
- [SPECS.md](./SPECS.md) — 32-bit cell encoding, Web Worker protocol, WebGL2 & world strata specs
- [REQUIREMENTS.md](./REQUIREMENTS.md) — Browser & development toolchain requirements
- [AGENTS.md](./AGENTS.md) — Guidelines for AI coding agents and contributors
- [CHANGELOG.md](./CHANGELOG.md) — Version history
- [CONTRIBUTING.md](./CONTRIBUTING.md) & [LICENSE](./LICENSE)

## GitHub Pages Deployment

Push this repository to GitHub (`main` or `master`), then enable **Repository Settings → Pages → Build and deployment → Source: GitHub Actions**. The workflow in [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) runs tests, builds `./dist` with relative paths (`base: './'`), and deploys automatically.

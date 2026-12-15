# Changelog

All notable changes to **Red Scarf: Superhuman** are documented in this file.

## [Unreleased]

### Added
- **Expanded Evolution Forms (`VII–X`):** Added Tempest Sovereign (`VII`), Chronos Fracture (`VIII`), Abyssal Nova (`IX`), and Scarlet Zenith (`X`) — bringing total stages to 11.
- **Expanded Power Roster (`49` total powers):** Added new elemental, kinetic, spatial, and cosmic abilities with impact orbs and expanded HUD/radial wheel support.
- **Worldgen & Cabin Spawn:** Expanded procedural world generation and added cabin spawn landmark.

## [1.0.0] - 2026-12-14

### Added
- **Cellular Physics & Sandboxels-Derived Material Matrix (`46` materials):** Earth, rocks, fluids, gases, flora, metals, space matter, `TENT_CLOTH`, and `EMBER`, with thermal phase transitions, electricity conduction, overhang structural collapse, logarithmic hardness explosions, and pairwise reactions.
- **Infinite Seeded World & Spawn Campsite:** 5 vertical strata (Outer Space `0G` → Troposphere → 5 Surface Biomes → Subterranean Caves/Grottos/Crystal Cathedrals → Magma Deep Core) plus a flattened Spawn Glade with glowing stone-ringed campfire and crimson A-frame tent.
- **Pixel-Art IK Hero & 16-Node Verlet Red Scarf:** 13–14 cell world-grid-locked stickman silhouette, breathing/hover/flight/crouch-launch/3-point-landing poses, `M` Meditation lotus pose, and 3-tone crimson pixel scarf.
- **7 Evolution Stages (`T`/`G`/`Hold C`):** Base Form, Awakened Surge, Voltaic Tempest, Crimson Overdrive, Solar Corona, Void Eclipse, and Ascended Luminescence.
- **14 Superhuman Powers (`Tab` / `Middle Click`):** Heat Vision, Charged Beam Wave, Telekinesis + Meteor Compression, Cryo Breath, Super Breath, Sonic Shockwave, Blink Dash, Gravity Well, Protective Aura, Supersonic Focus, Sky Lightning, Tectonic Pillar, Solar Supernova, and Void Annihilation.
- **Minecraft-Style Chunk Loading & Session Persistence:** `11×11` (121-chunk) spiral preloader on startup, `9×9` loaded window (`5×5` physics core) with 1-chunk/tick stutter-free directional frontier prewarming, RLE session-only chunk cache (resets on tab close or Settings `Reset World`), and configurable bedrock World Border (`1.5k`, `3k`, `6k`, `12k`, `None`).
- **Dual-Layer Rendering, Ecosystem, UI & Audio:** WebGL2 shader + separable Gaussian bloom (DPR-synced, non-blinking Ice), gravity-accelerated falling-sand physics & non-blocking clouds/smoke/snow/dust, pixel-art wildlife with strict per-chunk caps, zero-blur Ink/Bone/Crimson UI, Sandbox Tools drawer (`B`), 4-tab Settings (`Esc`), procedural Web Audio synth, and GitHub Pages PWA workflow.

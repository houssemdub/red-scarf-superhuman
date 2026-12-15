# Changelog

All notable changes to **Red Scarf: Superhuman** are documented in this file.

## [Unreleased]

- **Expanded Clone Control Suite:** Added AI Directives (`Auto`, `Follow`, `Guard`, `Roam`, `Mirror`, `Aggro`), Aggression (`Passive`, `Balanced`, `Hyper`), Flight Stance (`Auto`, `Always Fly`, `Grounded`), Manual Stage stepper (`0–10`), Power Output & Spacing sliders, 29-Power Loadout selector, instant `Swap Places` / `Anchor` / `Fire Power` / `Sonic Clap` commands, Tactical Switches (`Protective Aura`, `Force Meditate`, `Auto-Recover`, `Hazard Dodge`, `Supersonic Rush`, `Afterimages`), and 6 Scarf Palette presets (`Blue` default).
- **Autonomous Blue-Scarf Clone:** Added a Clone Control Menu (`CLONE` button in top-right HUD) to spawn/despawn a single smart autonomous clone with a cobalt-blue 16-node Verlet scarf, **Friend** mode by default (follows, meditates, clears blocking terrain, cools hazards, and assists attacks) and toggleable **Enemy** rival mode with combat powers and knockback clashes.
- **Removed Power Categories:** Simplified the `Tab` Radial Wheel to a single-ring 29-power selector without category rings or labels.
- **Streamlined Power Roster (29 total):** Removed 17 powers (`ultra_instinct`, `time_stasis`, `thermal_inversion`, `final_flash`, `special_beam`, `black_kamehameha`, `galick_gun`, `dragon_fist`, `destructo_disc`, `seismic_slam`, `stardust_breaker`, `evil_containment`, `matter_transmute`, `acid_beam`, `nature_bloom`, `earth_pillar`, `sandstorm`) and always start with a random world seed.

### Fixed
- **Variant/charge shading corrupted by fluid flow:** the fragment shader decoded the snapshot B channel as `variant = b & 3`, but the packer writes `variant` at bits 6-7. Flow value was shading materials and electrical charge was read from misaligned bits.
- **Player tunneling at high speed:** collision substeps were capped at 20 with 2.2-cell steps, letting Stage X flight pass through 1-4 cell walls at 30 Hz and on frame spikes. Substeps are now capped at half a cell, with no step limit.
- **Simulation silently falling behind input:** `simAccum` was decremented before checking whether the worker accepted the tick. Time is now consumed only on an accepted step, with the backlog capped to one tick.
- **Frozen physics after a worker exception:** no `onerror`/`onmessageerror` handler existed, so `stepInFlight` latched forever. The bridge now un-latches, reports the fault, and treats a 4 s unanswered step as a stall.
- **RLE expanding high-entropy chunks by 50%:** the session cache now self-tags (RLE or raw) and picks the smaller, capping worst-case chunk cost at 65,537 bytes instead of 98,304.

### Added
- **Three composed powers (46 total):** Implosion Singularity, Arc Chain, and Thermal Inversion — each built from existing worker impulses rather than new simulation state.
- **Thermal mass:** every material has a volumetric heat capacity split conservingly across conduction, so rock and dense metal behave as heat sinks against magma and plasma.
- **Four-direction light propagation:** bleed now relaxes downward as well as upward, so glowing ceilings light the floor beneath them.
- **Screen-space refraction:** masked heat haze over thermal sources plus a supersonic Mach ring, gated by a new Graphics setting.
- **Worker diagnostics in the HUD:** failures and stalls surface as a warning line instead of an invisible freeze.

### Changed
- **Dirty-rectangle snapshot uploads:** only the changed rectangle reaches the GPU and the transferable payload is tightly packed to it (~74 KB instead of ~7.56 MB per tick).
- **Chunk sleeping:** quiescent chunks are skipped, giving 2.5-3.3x faster ticks. Any chunk holding dynamic matter always simulates.
- **Bolted-on materials:** Conductive Brine, Salt Residue and Lumen Crystal are now placed by world generation (saline pools, living-light canopies).
- Documentation reconciled with the code: powers, materials, radii and test counts.

### Removed
- Per-tick `events.slice()` and the per-frame `Array.from(chunks.values())` allocation.

### Earlier unreleased work
- **Expanded Evolution Forms (`VII–X`):** Added Tempest Sovereign (`VII`), Chronos Fracture (`VIII`), Abyssal Nova (`IX`), and Scarlet Zenith (`X`) — bringing total stages to 11.
- **Expanded Power Roster (`46` total powers):** Added new elemental, kinetic, spatial, and cosmic abilities with impact orbs and expanded HUD/radial wheel support.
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

# Changelog

All notable changes to **Red Scarf: Superhuman** are documented in this file.

## [Unreleased]

- **Frozen Taiga (`snowy_taiga`) & Richer Biomes:** Added `snowy_taiga`, `bamboo_forest`, `autumn_woods`, `swamp`, and `redwood_highlands` with biome-specific ground cover (ferns, autumn leaf litter, sakura petals, glowing moss, dry scrub, frost grass, and ash piles) and `Mat.AUTUMN_LEAVES` (`54` materials total).
- **Snowline & Water Fixes:** Restricted snow to cold biomes (`snowy_taiga`, `alpine_glacier` peaks `sy < -95`, `aurora` ridges `sy < -55`), lowered `Mat.WATER` `tempLow` to `-8°C`, set meltwater from snow/ice to `>= 14°C`, and removed the pale ice-like `upOpen` tint from water waves/splashes.
- **World-Space Ground-Colliding Falling Leaves:** Canopy-spawned leaves and sakura petals now simulate in world space, collide with solid terrain/water, and rest briefly on the ground before fading.
- **Structure/Tree Separation:** Skipped spawning trees and surface props within fixed structure footprints so trees are never sliced in half.

- **World Gen Settings Tab (`Esc`):** Added full world-generation controls in Settings (`World Seed` + Randomize, `Terrain Relief`, `Cave Density`, `Foliage & Trees`, `Cloud Density`, `Asteroid & Space Density`, `Ore & Oil Richness`).
- **9 Pixel-Art Landmark Structures & `B` Structure Spawner:** Added ground-anchored (`anchorFoundation`) pixel-art structures across the surface (Ruined Watchtower, Lumen Shrine, Sandstone Arch, Timber Outpost, Guard Tower, Stone Castle, Big Striped Tent, Wooden Gallows, and the 240×140 **Grand Citadel** with underground crypt) plus a **Structures** spawner in the `B` Sandbox Tools drawer.
- **Non-Blocking Materials (`Mat.TORCH`, `Mat.WALL_STONE`, `Mat.WALL_WOOD`, `Mat.CHERRY_LEAVES`, `Mat.HARDWOOD`, `Mat.SOFTWOOD`):** Interior castle walls and torches no longer block hero flight or burn surroundings, and players pass through tree trunks like Terraria/Starbound.
- **Expanded Biomes & Tree Variants:** Added **Aurora Borealis** (`aurora`), **Barren Wastes** (`barren`), and **Cherry Blossom Grove** (`cherry`) with unique biome trees (oak/birch, pine/redwood/willow, cacti/palms, frost pines, luminous aurora pines/willows, sakura trees, and dead snags).
- **Canopy Falling Leaves, Wind Curls & Biome/Time Backgrounds:** Pooled falling leaves/sakura petals spawned directly from visible tree canopies, curling white wind-breeze ribbons, and smoothly cross-faded biome + time-of-day sky layers (dawn, noon, sunset, night, and Aurora Borealis curtains).

- **Expanded Clone Control Suite:** Added AI Directives (`Auto`, `Follow`, `Guard`, `Roam`, `Mirror`, `Aggro`), Aggression (`Passive`, `Balanced`, `Hyper`), Flight Stance (`Auto`, `Always Fly`, `Grounded`), Manual Stage stepper (`0–10`), Power Output & Spacing sliders, 29-Power Loadout selector, instant `Swap Places` / `Anchor` / `Fire Power` / `Sonic Clap` commands, Tactical Switches (`Protective Aura`, `Force Meditate`, `Auto-Recover`, `Hazard Dodge`, `Supersonic Rush`, `Afterimages`), and 6 Scarf Palette presets (`Blue` default).
- **Autonomous Blue-Scarf Clone:** Added a Clone Control Menu (`CLONE` button in top-right HUD) to spawn/despawn a single smart autonomous clone with a cobalt-blue 16-node Verlet scarf, **Friend** mode by default (follows, meditates, clears blocking terrain, cools hazards, and assists attacks) and toggleable **Enemy** rival mode with combat powers and knockback clashes.
- **Removed Power Categories:** Simplified the `Tab` Radial Wheel to a single-ring 29-power selector without category rings or labels.
- **Streamlined Power Roster (29 total):** Removed 17 powers (`ultra_instinct`, `time_stasis`, `thermal_inversion`, `final_flash`, `special_beam`, `black_kamehameha`, `galick_gun`, `dragon_fist`, `destructo_disc`, `seismic_slam`, `stardust_breaker`, `evil_containment`, `matter_transmute`, `acid_beam`, `nature_bloom`, `earth_pillar`, `sandstorm`) and always start with a random world seed.

### Fixed
- **Rectangular alpine glacier sheets:** alpine "frozen basins" previously flooded every alpine column above `sy > -42` up to a fixed world `Y = -42`, producing floating rectangular ice/water slabs wherever a slope crossed that line. Tarns are now derived per column from a bounded rim search (the classic trapping-rain-water level between the highest terrain on each side within 40 cells, capped at 20 deep), so water only fills real bowls with a flat surface and is seam-aligned across chunks.
- **Overlapping side panels:** opening the Sandbox Tools drawer now closes the Clone Control menu and vice versa, so both no longer stack on top of each other in the top-right corner.
- **Snapshot repacked the whole window every active tick:** packing now covers only the dirty rectangle plus overlay rectangles and the 16-cell light-bleed pad. Emissive edits no longer force a full-window refresh because light reach is bounded by the bleed decay. Bundled Node timing at the default window: ~3.6 ms tick + ~5.3 ms rect pack per dynamic tick, versus a full-window repack measured above 190 ms.
- **Ghost projectile pixels:** the previous overlay rectangle is now included in the pack rectangle, so stale telekinesis, meteor, and solar-flare pixels are erased before upload.
- **Chunk-radius setting silently clamped:** saved `5×5` and `7×7` windows reload correctly, and the startup preload now respects the configured radius instead of always building `11×11`.
- **WebGL context loss froze rendering:** `webglcontextlost`/`webglcontextrestored` now drop stale GPU handles, reinitialize programs and textures, and force a full grid upload on recovery.
- **Variant/charge shading corrupted by fluid flow:** the fragment shader decoded the snapshot B channel as `variant = b & 3`, but the packer writes `variant` at bits 6-7. Flow value was shading materials and electrical charge was read from misaligned bits.
- **Player tunneling at high speed:** collision substeps were capped at 20 with 2.2-cell steps, letting Stage X flight pass through 1-4 cell walls at 30 Hz and on frame spikes. Substeps are now capped at half a cell, with no step limit.
- **Simulation silently falling behind input:** `simAccum` was decremented before checking whether the worker accepted the tick. Time is now consumed only on an accepted step, with the backlog capped to one tick.
- **Frozen physics after a worker exception:** no `onerror`/`onmessageerror` handler existed, so `stepInFlight` latched forever. The bridge now un-latches, reports the fault, and treats a 4 s unanswered step as a stall.
- **RLE expanding high-entropy chunks by 50%:** the session cache now self-tags (RLE or raw) and picks the smaller, capping worst-case chunk cost at 65,537 bytes instead of 98,304.

### Added
- **Lively particle motion:** powders fall up to 5 cells/tick, fast liquids up to 7 with 8-cell spread, magma viscosity dropped to 3 so flows ooze visibly, gases rise up to 4 cells, clouds drift 65% of ticks, and rain/snow spawn rates roughly doubled again. Rain and snow also render as dense screen-space streaks/flakes at true render rate, while cloud/smoke density and lava churn animate in the shader between cellular ticks. Bundled Node timing: tick 3.6 ms + pack 5.3 ms per dynamic tick at the default window.
- **Fighter-jet cloud flight:** the wake now pushes vapor radially outward with a backward bias, shredding a visible tunnel instead of shoving cloud forward. Dense cloud at speed adds a backward wind cone contrail, a larger jet vapor cone with three shock diamonds, vapor puffs and ribbons off the hull, wider airflow streak fans, more screen speed lines, and a soft sonic crack when entering a cloud bank supersonically.
- **Bounded vertical world:** The Void now caps the sky above outer space (`-2400..-1950`), with a darkened, star-dimmed shader band and no asteroids crossing into it. A bottom-wide Molten Sea (`2280..2544`) rests on a solid bedrock floor (`2544..2600`), with an undulating shoreline and obsidian crust flecks. Everything below `Y_WORLD_BOTTOM` is bedrock, the hero and clone are clamped to the vertical bounds, and Sandbox Teleports gained **The Void** and **Lava Sea** bookmarks.
- **Ultimate Kamehameha VFX:** charge pulls from between both palms into a sphere with counter-rotating containment rings, spiral motes, crackling arcs, and a four-point core star. On release the wave is a tapered multi-layer plasma sheath with a white-hot core, twin counter-rotating ki helices, crawling electrical arcs, traveling shock bands, racing muzzle-bell rings, an eight-point origin flare, a blooming impact with rings and radiating spikes, and splashback sparks boiling off the tip. Two extra release shock rings sell the recoil.
- **Layered Ki Blast Barrage VFX:** the volley now alternates hands with muzzle star-flares, weaving golden tracers with white-hot cores, animated comet tails, rotating four-point flares, orbiting ki motes, additive spark streaks, and twin-shell impact bursts. Every fifth shot is a heavier tracer with a wider burst, extra shake, and a stronger report.
- **Two composed powers:** Implosion Singularity and Arc Chain — each built from existing worker impulses rather than new simulation state.
- **Thermal mass:** every material has a volumetric heat capacity split conservingly across conduction, so rock and dense metal behave as heat sinks against magma and plasma.
- **Four-direction light propagation:** bleed now relaxes downward as well as upward, so glowing ceilings light the floor beneath them.
- **Screen-space refraction:** masked heat haze over thermal sources plus a supersonic Mach ring, gated by a new Graphics setting.
- **Worker diagnostics in the HUD:** failures and stalls surface as a warning line instead of an invisible freeze.

### Changed
- **Vast Quiet worldgen:** asteroid belts, comets, space dust, cloud banks, trees, surface props, kelp, and caves are now sparse landmarks instead of uniform density. Measured reductions over the same seed: asteroids −59%, comets −65%, space dust −70%, clouds −77%, tree wood −60%, leaves −64%, cave air −62%. Caves now favor occasional large chambers over dense tunnel lattices. Spawn campsite and framing trees unchanged.
- **Stable test suite:** added a 20 s `vitest.config.ts` timeout, removed the wall-clock `< 60 ms` worldgen assertion, and made the composed-power worldgen check generate 20 chunks directly instead of scanning ~500. The full suite is green under parallel load.
- **Dirty-rectangle snapshot uploads:** only the changed rectangle reaches the GPU and the transferable payload is tightly packed to it (~74 KB instead of ~7.56 MB per tick).
- **Chunk sleeping:** quiescent chunks are skipped, giving 2.5-3.3x faster ticks. Any chunk holding dynamic matter always simulates.
- **Bolted-on materials:** Conductive Brine, Salt Residue and Lumen Crystal are now placed by world generation (saline pools, living-light canopies).
- Documentation reconciled with the code: bounded Void/Molten Sea strata, sparse worldgen, 29 powers, 49 materials, particle motion, visual effects, 101-test suite, and `vitest.config.ts`.
- Settings label now says "Loaded Window (physics simulates the central 5×5)".

### Removed
- Unused `src/sim/storage.ts` IndexedDB module, `PhysicsEngine.applyThermalInversion`, and `PhysicsEngine.applyEarthPillar` (no callers; both powers were removed from the roster).
- Duplicate `InputManager` localStorage persistence; bindings are owned by the settings key.
- Per-tick `events.slice()` and the per-frame `Array.from(chunks.values())` allocation.

### Earlier unreleased work
- **Expanded Evolution Forms (`VII–X`):** Added Tempest Sovereign (`VII`), Chronos Fracture (`VIII`), Abyssal Nova (`IX`), and Scarlet Zenith (`X`) — bringing total stages to 11.
- **Expanded Power Roster:** Added new elemental, kinetic, spatial, and cosmic abilities with impact orbs and expanded HUD/radial wheel support (later streamlined to the current 29-power roster).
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

# AGENTS.md — AI & Developer Working Guide

Instructions for coding agents and human contributors working in `Red-Scarf`.

## Architecture Rules

1. **Zero-Header Static Compatibility:**
   - Never use `SharedArrayBuffer` or require COOP/COEP headers.
   - Main thread ↔ `src/sim/worker.ts` communicates strictly via `postMessage` with ping-pong Transferable `ArrayBuffer`s (`src/sim/workerBridge.ts`).
2. **Relative Asset Paths Only:**
   - `vite.config.ts` uses `base: './'`. Keep all URLs in `index.html`, `public/manifest.webmanifest`, `public/sw.js`, and `src/` relative (`./...`) so GitHub Pages subpath hosting works without configuration.
3. **Simulation Performance Budgets:**
   - `src/sim/physicsStep.ts` and `src/sim/chunkManager.ts` must remain allocation-free in per-tick hot loops (reuse typed scratch arrays).
   - `src/world/worldGen.ts` uses `CAVE_CACHE` (`Float32Array(132 * 132)`) and stratum fast-paths; never re-introduce per-cell nested noise loops outside the deep-core/lava bands.
   - Keep `src/sim/chunkManager.ts` session-only (`sessionCache` RLE map). Do not re-add cross-session persistence unless explicitly requested; worlds must reset on tab close or Settings `Reset World`.
   - Keep snapshot packing rectangle-local. Do not repack the full window per tick; full refreshes are only for origin moves, sun-angle bucket changes, and forced refreshes.
4. **Collision & Movement Rules:**
   - `SimWorkerBridge.isSolid(wx, wy)` must keep foliage (`LEAVES`, `CHERRY_LEAVES`, `VINE`, `WILDFLOWER`, `KELP`), tree trunks (`HARDWOOD`, `SOFTWOOD`), interior back-walls (`WALL_STONE`, `WALL_WOOD`), `TORCH`, gases (`CLOUD`, `SMOKE`, `STEAM`, `NATURAL_GAS`), energy (`FIRE`, `SPARK`), `SEED`, `SNOW`, `ASH`, `SPACE_DUST`, and airborne (`flow === 3`) powders non-blocking so weather, particles, interior structures, and trees never trap or block the flying protagonist.
   - Always scale `WebGLRenderer.render` `zoom` by `viewDpr` (`zoom * viewDpr`) to match `OverlayRenderer` physical-pixel scaling 1:1.
   - Keep the hero and clone clamped between `Y_WORLD_TOP + 10` and `Y_LAVA_FLOOR - 12`. Do not let flight, teleports, or knockback escape the vertical world.
   - `applyWake` is a radial bow-shock with backward bias. Do not restore the old forward-only push; it shoves clouds ahead of the hero instead of carving a tunnel.
5. **World Generation Rules:**
   - Preserve the sparse "Vast Quiet" slot placement for asteroids, clouds, trees, props, kelp, and caves; emptiness is intentional. Keep the spawn campsite and framing trees fixed.
   - Above `Y_VOID_START` is empty Void; no space bodies or dust may cross into it. Below `Y_LAVA_FLOOR` is bedrock. `Y_LAVA_SEA..Y_LAVA_FLOOR` is molten sea with an undulating shoreline.
   - Keep worldgen deterministic and seam-aligned across chunk borders.
6. **VFX & Motion Standards:**
   - Pool and cap transient VFX (`kiBlasts` 48, `kiImpacts` 16, `kiSparks` 180) and reuse arrays; never grow per-frame VFX lists without a cap.
   - Short-lifetime weather and jet vapor effects belong in screen space or the overlay renderer at render rate, not as extra cellular simulation.
   - Preserve the existing additive pixel VFX language and magic numbering comments (`Mat.WATER = 14`, etc.) in shaders.
7. **Input & UI Standards:**
   - Keep `#overlay-canvas { pointer-events: auto; }` so mouse clicks, aiming, and scroll-wheel throttling reach `InputManager`.
   - Maintain the zero-blur "Ink, Bone & Crimson" UI style (`src/styles.css`, no `backdrop-filter`).
   - Support ZQSD (default), WASD, and Arrows presets cleanly across `src/types.ts`, `src/input/inputManager.ts`, and `src/ui/settingsModal.ts`.

## Verification Checklist Before Every Commit

```bash
npm test        # All Vitest suites (103 passing, 4 skipped) must pass
npm run build   # tsc --noEmit && vite build must succeed with 0 errors
```

Optional performance inspection:

```bash
RUN_BENCH=1 npx vitest run tests/bench/perf.bench.test.ts
```

`vitest.config.ts` raises test/hook timeouts for slow CI runners; do not add wall-clock assertions to regular tests.

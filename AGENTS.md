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
   - `src/world/worldGen.ts` uses `CAVE_CACHE` (`Float32Array(132 * 132)`) and stratum fast-paths; never re-introduce per-cell nested noise loops.
   - Keep `src/sim/chunkManager.ts` session-only (`sessionCache` RLE map). Do not re-add cross-session persistence unless explicitly requested; worlds must reset on tab close or Settings `Reset World`.
4. **Collision & Movement Rules:**
   - `SimWorkerBridge.isSolid(wx, wy)` must keep foliage (`LEAVES`, `VINE`, `WILDFLOWER`, `KELP`), gases (`CLOUD`, `SMOKE`, `STEAM`, `NATURAL_GAS`), energy (`FIRE`, `SPARK`), `SEED`, `SNOW`, `ASH`, `SPACE_DUST`, and airborne (`flow === 3`) powders non-blocking so weather, particles, and trees never trap or block the flying protagonist.
   - Always scale `WebGLRenderer.render` `zoom` by `viewDpr` (`zoom * viewDpr`) to match `OverlayRenderer` physical-pixel scaling 1:1.
5. **Input & UI Standards:**
   - Keep `#overlay-canvas { pointer-events: auto; }` so mouse clicks, aiming, and scroll-wheel throttling reach `InputManager`.
   - Maintain the zero-blur "Ink, Bone & Crimson" UI style (`src/styles.css`, no `backdrop-filter`).
   - Support ZQSD (default), WASD, and Arrows presets cleanly across `src/types.ts`, `src/input/inputManager.ts`, and `src/ui/settingsModal.ts`.

## Verification Checklist Before Every Commit

```bash
npm test    # All Vitest suites (cell, rle, physics, worldGen, player) must pass
npm run build   # tsc --noEmit && vite build must succeed with 0 errors
```

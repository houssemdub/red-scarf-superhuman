# REQUIREMENTS.md — Runtime & Development Requirements

## Player Requirements (Browser)
- **Supported Browsers:** Modern desktop browsers with **WebGL2**, **ES2022 Web Workers**, and **Web Audio API**:
  - Mozilla Firefox 115+
  - Google Chrome / Chromium / Microsoft Edge 115+
  - Safari 16+
- **Hosting:** Any static HTTPS or `localhost` server. GitHub Pages works out of the box; no `COOP`/`COEP` headers are required.
- **Hardware:** Integrated or dedicated GPU with WebGL2 support. A discrete GPU is recommended for smooth 60 Hz simulation and full bloom/refraction.
- **Input:** Mouse + keyboard (`ZQSD`, `WASD`, or `Arrows`). Touch controls are not implemented yet.
- **Storage:** `localStorage` for settings; the world itself is session-only and resets when the tab closes or **Reset World** is used.

## Developer Requirements
- **Node.js:** `v20+` (tested on `v26.13.0`) with `npm`
- **Core Dev Dependencies** (zero runtime dependencies):
  - `typescript` `^5.8.2`
  - `vite` `^6.2.2`
  - `vitest` `^3.0.9`
- **Optional:** Python 3.10+ with `Pillow` (used only for offline PNG/icon asset generation).

## Verification Commands
```bash
npm install
npm test        # 102 Vitest checks, 4 skipped
npm run build   # tsc --noEmit && vite build
npm run dev     # Local dev server (default Vite port 5173)
RUN_BENCH=1 npx vitest run tests/bench/perf.bench.test.ts   # optional timing report
```

## Platform Notes
- Development is supported on Windows, macOS, and Linux.
- The production bundle uses relative asset paths and can be hosted from any subdirectory.
- No service worker is registered on `file://`; use a local HTTP server for offline/PWA behavior.

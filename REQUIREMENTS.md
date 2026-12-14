# REQUIREMENTS.md — Runtime & Development Requirements

## Player Requirements (Browser)
- **Supported Browsers:** Modern desktop browsers with **WebGL2**, **ES2022 Web Workers**, and **Web Audio API**:
  - Mozilla Firefox 115+
  - Google Chrome / Chromium / Microsoft Edge 115+
  - Safari 16+
- **Hosting:** Any static HTTPS or `localhost` server (GitHub Pages supported out of the box—no `COOP`/`COEP` headers required).
- **Hardware:** Integrated or dedicated GPU with WebGL2 support; mouse + keyboard (`ZQSD`, `WASD`, or `Arrows`).

## Developer Requirements
- **Node.js:** `v20+` (tested on `v26.13.0`) with `npm`
- **Core Dev Dependencies** (zero runtime dependencies):
  - `typescript` `^5.8.2`
  - `vite` `^6.2.2`
  - `vitest` `^3.0.9`
- **Optional:** Python 3.10+ with `Pillow` (used only for offline PNG/icon asset generation).

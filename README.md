# Red Scarf: Superhuman

A 2D cellular-physics superhuman sandbox & exploration web game built with TypeScript, WebGL2, Web Workers, Canvas 2D pixel-art rendering, and procedural Web Audio. Purely client-side with zero runtime dependencies and GitHub Pages PWA support.

## Controls (`ZQSD` default — switch to `WASD` or `Arrows` in `Esc` Settings)

- `Z / Q / S / D`: Move / omnidirectional flight (double-tap `Q` / `D` to dash)
- `Space`: Jump / hold on ground for super-launch / tap mid-air to hover or fly
- `Shift`: Supersonic sprint & flight burst
- `M`: Toggle Meditation Pose (lotus levitation, calms wildlife, passive mastery)
- `Tab` / `Middle Click`: Slow-motion 14-Power Radial Wheel (tap to toggle OR hold & release)
- `Left Click`: Use active power | `Right Click`: Telekinesis (`Hold E` to compress Meteor)
- `A`: Sonic Shockwave | `F`: Protective Aura
- `T` / `G` / `Hold C`: Ascend / Descend / Charge through 7 Evolution Stages
- `Scroll` / `1–0`: Continuous Power Output (`0–100`)
- `B`: Sandbox Tools & Teleport Bookmarks | `Esc`: Settings & Reset World

## Development

```bash
npm install
npm run dev       # Local dev server (http://localhost:5173)
npm test          # Run Vitest simulation & unit test suite
npm run build     # Typecheck + production static bundle in ./dist
npm run preview   # Preview ./dist locally
```

## GitHub Pages Deployment

Push this repository to GitHub (`main` or `master`), then open **Repository Settings → Pages → Build and deployment → Source: GitHub Actions**. The included `.github/workflows/deploy.yml` runs tests, builds `./dist` with relative paths (`base: './'`), and publishes automatically.

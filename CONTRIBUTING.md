# Contributing to Red Scarf: Superhuman

Thanks for taking a look. This is a zero-runtime-dependency browser game; keep it that way.

## Setup
1. Fork and clone the repository, then run `npm install`.
2. Start the dev server with `npm run dev` (default Vite port `5173`).
3. Read `AGENTS.md` before touching simulation, worker, or rendering code. Read `SPECS.md` for cell encoding, worker protocol, and world strata.

## Before Opening a PR
```bash
npm test        # 101 passing checks, 4 skipped
npm run build   # strict TypeScript + production bundle
```

- Keep runtime dependencies at zero (`package.json` has none).
- Preserve relative `./` paths so static GitHub Pages subpath hosting keeps working.
- Add or update a Vitest check for any non-trivial logic change. Tests live in `tests/`; opt-in timing lives in `tests/bench/`.
- Update `CHANGELOG.md` under `[Unreleased]` when behavior changes.
- Keep hot simulation loops allocation-free and snapshot packing rectangle-local.
- Match the existing zero-blur Ink, Bone & Crimson UI style.

## Good First Areas
- Worldgen density and new sparse landmarks (`src/world/worldGen.ts`).
- Power VFX polish in `src/render/overlayRenderer.ts` and `src/powers/powerSystem.ts`.
- Accessibility: larger text, reduced motion, clearer key prompts.
- Browser/performance testing on lower-end GPUs.

## Reporting Bugs
Include the browser and version, seed if relevant, console error text, and a short reproduction. Never paste secrets or private tokens.

## License
By contributing, you agree that your changes are licensed under the repository's MIT license.

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // World generation and full-window physics tests are CPU-heavy; allow slow CI
    // runners to finish without flaking. Wall-clock performance lives in tests/bench.
    testTimeout: 20000,
    hookTimeout: 20000,
  },
});

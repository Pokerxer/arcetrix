import { defineConfig } from 'vitest/config';
import path from 'node:path';
// Inspect & Pay at Pickup — storefront C1/C2 tests (pure logic + flag gating).
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  css: { postcss: { plugins: [] } },
  test: { environment: 'jsdom', maxWorkers: 1, setupFiles: ['./vitest.pickup.setup.ts'], include: ['src/**/pickup/**/*.test.ts', 'src/**/pickup/**/*.test.tsx'] },
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
});

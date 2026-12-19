import { defineConfig } from 'vitest/config';
import path from 'node:path';
// Vendor signup form (rendered in jsdom). Run: pnpm exec vitest run --config vitest.vendors.config.ts
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  css: { postcss: { plugins: [] } },
  test: { environment: 'jsdom', maxWorkers: 1, setupFiles: ['./vitest.shop.setup.ts'], include: ['src/app/vendors/**/*.test.tsx'] },
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
});

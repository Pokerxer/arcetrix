import { defineConfig } from 'vitest/config';
import path from 'node:path';
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  // Next uses string plugin names; Vite needs plugin objects (same as vitest.shop.config.ts).
  css: { postcss: { plugins: [] } },
  test: {
    environment: 'jsdom',
    maxWorkers: 1,
    include: [
      'src/app/search-result/**/*.test.{ts,tsx}',
      // Modal result-row navigation lives with the modal component.
      'src/components/Modal/**/*.test.{ts,tsx}',
    ],
  },
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
});

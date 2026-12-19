import { defineConfig } from 'vitest/config';
import path from 'node:path';
// Storefront country/language/currency menu (jsdom). Run: ./node_modules/.bin/vitest run --config vitest.market.config.ts
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  css: { postcss: { plugins: [] } },
  test: { environment: 'jsdom', maxWorkers: 1, setupFiles: ['./vitest.shop.setup.ts'], include: ['src/components/Header/market-switcher.test.tsx', 'src/components/Cart/market-currency.test.tsx'] },
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
});
